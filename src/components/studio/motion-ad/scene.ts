import "client-only";

import * as THREE from "three";
import {
  CAMERA_DISTANCE,
  cameraPose,
  coverNeeded,
  displacementFor,
  FOV_DEG,
  frameToPhoto,
  photoPlane,
} from "@/lib/motion/camera";
import { OUTPUT_SIZE } from "@/lib/motion/formats";
import { regionStats, type FrameRect, type LuminanceStats } from "@/lib/motion/overlay";
import type { AdFormat, CameraMove } from "@/lib/types";

// The motion ad's 3D scene (docs/SCREENS.md §9, "How it works"): the photo on a finely
// divided plane, each vertex pushed toward the camera by the depth map, filmed along the
// chosen camera move (src/lib/motion/camera.ts), with the text drawn over it. The canvas is
// the video: the preview shows it and the recorder (./recorder.ts) films it, at the
// format's output size (720 x 1280, or 720 x 720 for the square).
//
// Loaded on demand (three.js is large), once there is a depth map to show. One scene per
// canvas: a new photo swaps the textures; dispose() frees every GPU resource and the
// WebGL context when the tool goes. The photo's ImageBitmap stays its caller's: the GPU
// keeps its own copy once the first frame is drawn (and three.js uploads it again if the
// context comes back after a loss).
//
// A phone can take the WebGL context away (backgrounded, short of memory). The scene says
// so through `onContextChange`, draws nothing while it is gone, and says so again if the
// browser gives it back.

export interface SceneSource {
  /** The photo, at most 2048px on its longest side. The caller owns it (and closes it). */
  photo: ImageBitmap;
  /** One byte per pixel, lighter is closer, in the photo's proportions. */
  depth: { data: Uint8Array; width: number; height: number };
}

export interface SceneLook {
  move: CameraMove;
  /** Depth strength, 0 to 100. */
  depth: number;
  format: AdFormat;
  /** The ad's length in seconds: one loop of the move. */
  length: number;
}

/** Vertices along the photo's longest side: fine enough that the depth reads as a surface. */
const SEGMENTS = 320;

/** What shows if the plane ever falls short of the frame: night, as the stage around it. */
const CLEAR_COLOR = new THREE.Color("#17181F");

/** The longest side of the copy of the photo read for the ink under the text: fine enough to see a sequin's highlight under a 12px line. */
const SAMPLE_SIZE = 320;

// Each vertex is lifted toward the rest camera along its ray (liftAlongRay in
// src/lib/motion/camera.ts): forward by the depth, and in toward the axis in proportion, so
// the photo keeps its framing. The mesh is scaled to the plane's size in x and y only, so
// the lift is in scene units.
const VERTEX = /* glsl */ `
  uniform sampler2D depthMap;
  uniform float displacement;
  uniform float cameraDistance;
  varying vec2 vUv;

  void main() {
    // Both textures keep their rows top first (ImageBitmap and DataTexture are not flipped).
    vUv = vec2(uv.x, 1.0 - uv.y);
    float lift = texture2D(depthMap, vUv).r * displacement;
    vec3 lifted = vec3(position.xy * (1.0 - lift / cameraDistance), lift);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(lifted, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D photo;
  varying vec2 vUv;

  void main() {
    gl_FragColor = texture2D(photo, vUv);
    #include <colorspace_fragment>
  }
`;

export type OverlayPainter = (context: CanvasRenderingContext2D, width: number, height: number) => void;

export class AdScene {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV_DEG, 9 / 16, 0.05, 20);
  private readonly material: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly hudScene = new THREE.Scene();
  private readonly hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly overlayCanvas: HTMLCanvasElement;
  private overlayTexture: THREE.CanvasTexture;
  private readonly hud: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private photoTexture: THREE.Texture | null = null;
  private depthTexture: THREE.DataTexture | null = null;
  private photoAspect = 1;
  private sample: { data: Uint8ClampedArray; width: number; height: number } | null = null;
  private look: SceneLook;
  private plane = { width: 2, height: 2 };
  private readonly mirrors = new Set<HTMLCanvasElement>();
  private disposed = false;
  private lost = false;
  private readonly onContextChange: ((lost: boolean) => void) | undefined;

  private readonly handleContextLost = (event: Event) => {
    // Asks the browser to give the context back when it can (three.js does too).
    event.preventDefault();
    this.lost = true;
    this.onContextChange?.(true);
  };

  private readonly handleContextRestored = () => {
    this.lost = false;
    this.onContextChange?.(false);
  };

  constructor(canvas: HTMLCanvasElement, source: SceneSource, look: SceneLook, onContextChange?: (lost: boolean) => void) {
    this.canvas = canvas;
    this.onContextChange = onContextChange;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.renderer.setClearColor(CLEAR_COLOR, 1);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        photo: { value: null },
        depthMap: { value: null },
        displacement: { value: 0 },
        cameraDistance: { value: CAMERA_DISTANCE },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), this.material);
    // The displaced surface can reach past the plane's flat bounds; never cull it.
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    this.overlayCanvas = document.createElement("canvas");
    this.overlayTexture = this.overlayTextureOf(this.overlayCanvas);
    this.hud = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: this.overlayTexture, transparent: true, depthTest: false, depthWrite: false }),
    );
    this.hudScene.add(this.hud);

    this.look = look;
    this.setSource(source);
    canvas.addEventListener("webglcontextlost", this.handleContextLost);
    canvas.addEventListener("webglcontextrestored", this.handleContextRestored);
  }

  /** The WebGL context is gone for now: nothing draws until the browser gives it back. */
  get contextLost(): boolean {
    return this.lost;
  }

  /** Some mirror shows the frames, so they are needed even while the stage is out of view. */
  get mirrored(): boolean {
    return this.mirrors.size > 0;
  }

  private overlayTextureOf(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    return texture;
  }

  /** A new photo and its depth map, replacing the last (whose GPU copies are freed). */
  setSource({ photo, depth }: SceneSource) {
    if (this.disposed) return;
    this.photoTexture?.dispose();
    this.depthTexture?.dispose();
    this.mesh.geometry.dispose();

    this.photoAspect = photo.width / photo.height;

    const photoTexture = new THREE.Texture(photo);
    photoTexture.colorSpace = THREE.SRGBColorSpace;
    photoTexture.flipY = false;
    photoTexture.minFilter = THREE.LinearMipmapLinearFilter;
    photoTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    photoTexture.needsUpdate = true;
    this.photoTexture = photoTexture;

    const depthTexture = new THREE.DataTexture(depth.data, depth.width, depth.height, THREE.RedFormat, THREE.UnsignedByteType);
    depthTexture.unpackAlignment = 1;
    depthTexture.minFilter = THREE.LinearFilter;
    depthTexture.magFilter = THREE.LinearFilter;
    depthTexture.needsUpdate = true;
    this.depthTexture = depthTexture;

    this.material.uniforms.photo.value = photoTexture;
    this.material.uniforms.depthMap.value = depthTexture;

    const across = this.photoAspect >= 1 ? SEGMENTS : Math.max(32, Math.round(SEGMENTS * this.photoAspect));
    const down = this.photoAspect >= 1 ? Math.max(32, Math.round(SEGMENTS / this.photoAspect)) : SEGMENTS;
    this.mesh.geometry = new THREE.PlaneGeometry(1, 1, across, down);

    // A small copy of the photo, read for the ink under the text.
    const scale = SAMPLE_SIZE / Math.max(photo.width, photo.height);
    const width = Math.max(1, Math.round(photo.width * scale));
    const height = Math.max(1, Math.round(photo.height * scale));
    const sampler = document.createElement("canvas");
    sampler.width = width;
    sampler.height = height;
    const context = sampler.getContext("2d", { willReadFrequently: true });
    if (context) {
      context.drawImage(photo, 0, 0, width, height);
      this.sample = { data: context.getImageData(0, 0, width, height).data, width, height };
    } else {
      this.sample = null;
    }
    this.setLook(this.look, true);
  }

  /** The camera move, depth strength, format and length. Takes effect on the next render. */
  setLook(look: SceneLook, force = false) {
    if (this.disposed) return;
    this.look = look;
    const { width, height } = OUTPUT_SIZE[look.format];
    if (force || this.canvas.width !== width || this.canvas.height !== height) {
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.overlayCanvas.width = width;
      this.overlayCanvas.height = height;
      // A texture keeps the size it was first uploaded at, so a new size needs a new one.
      this.overlayTexture.dispose();
      this.overlayTexture = this.overlayTextureOf(this.overlayCanvas);
      this.hud.material.map = this.overlayTexture;
      this.hud.material.needsUpdate = true;
    }
    const lift = displacementFor(look.depth);
    this.plane = photoPlane(coverNeeded(look.move, width / height, lift), this.photoAspect);
    this.mesh.scale.set(this.plane.width, this.plane.height, 1);
    this.material.uniforms.displacement.value = lift;
  }

  /** The luminance of the photo under a part of the still frame (0 to 1): typical, and its dark and bright spots. */
  luminanceAt(rect: FrameRect): LuminanceStats {
    if (!this.sample) return { median: 0.18, low: 0.18, high: 0.18 };
    const { width, height } = OUTPUT_SIZE[this.look.format];
    const aspect = width / height;
    const a = frameToPhoto({ x: rect.x0, y: rect.y0 }, aspect, this.plane);
    const b = frameToPhoto({ x: rect.x1, y: rect.y1 }, aspect, this.plane);
    return regionStats(this.sample.data, this.sample.width, this.sample.height, { x0: a.x, y0: a.y, x1: b.x, y1: b.y });
  }

  /** Redraws the text over the video. */
  paintOverlay(paint: OverlayPainter) {
    if (this.disposed) return;
    const context = this.overlayCanvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    paint(context, this.overlayCanvas.width, this.overlayCanvas.height);
    this.overlayTexture.needsUpdate = true;
  }

  /** Draws the frame `t` seconds into the ad, then copies it to any mirrors. */
  render(t: number) {
    if (this.disposed || this.lost) return;
    const pose = cameraPose(this.look.move, t, this.look.length);
    this.camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    this.camera.up.set(pose.up.x, pose.up.y, pose.up.z);
    this.camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.render(this.hudScene, this.hudCamera);
    // In the same task as the render, before the browser clears the drawing buffer.
    this.mirrors.forEach((mirror) => {
      mirror.getContext("2d")?.drawImage(this.canvas, 0, 0, mirror.width, mirror.height);
    });
  }

  /** A smaller canvas that shows every frame too (the phone settings sheet's pinned preview). */
  addMirror(mirror: HTMLCanvasElement) {
    this.mirrors.add(mirror);
  }

  removeMirror(mirror: HTMLCanvasElement) {
    this.mirrors.delete(mirror);
  }

  /** Frees the textures, geometry, materials and the WebGL context. The scene cannot be used after. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    // Before forceContextLoss below, which fires the loss event.
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.mirrors.clear();
    this.photoTexture?.dispose();
    this.depthTexture?.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.overlayTexture.dispose();
    this.hud.geometry.dispose();
    this.hud.material.dispose();
    this.renderer.dispose();
    // A context the browser already took cannot be given up again.
    if (!this.lost) this.renderer.forceContextLoss();
  }
}
