import type { CameraMove } from "../types";

// The motion ad's four camera moves (docs/SCREENS.md §9) as pure functions of time, so the
// preview, the recorder and the tests all agree on where the camera is at any moment.
//
// The scene: the photo lies on a plane at z = 0, and its depth map (lighter is closer) lifts
// each point toward the camera along the ray the camera saw it on, so the garment stands
// off the wall and yet, from the rest position, every pixel is where the photo had it (the
// garment does not grow as it comes forward). At rest the camera sits on the z axis looking
// down -z, and the frame shows y from -1 to 1 on the plane: one unit is half the frame's
// height, whatever the output size.
//
// Each move goes from its start pose to its end pose and back over the ad's length, on a
// sine, so the last frame meets the first and the video loops without a jump (Reels play
// on repeat). The preview the tool had before (MotionPreview, the CSS parallax) loops the
// same way, out and back over the length.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CameraPose {
  position: Vec3;
  /** The point the camera looks at. */
  target: Vec3;
  /** The camera's up direction, tilted by the move's roll. */
  up: Vec3;
}

/** The vertical field of view, in degrees: a long lens, so the photo is not distorted. */
export const FOV_DEG = 30;

/** How far the camera sits from the plane at rest, so the frame is 2 units tall there. */
export const CAMERA_DISTANCE = 1 / Math.tan((FOV_DEG * Math.PI) / 360);

/**
 * How far the lightest part of the depth map comes forward at full depth strength (100),
 * in the same units. The default 60 lifts it 0.6, a tenth of the way to the camera.
 */
export const MAX_DISPLACEMENT = 1;

/** Orbit turns about a point this far in front of the wall: about where the garment stands. */
const PIVOT_Z = 0.3;

/** The ad's frames per second, for the preview's clock and the recording. */
export const FPS = 30;

/**
 * Where a loop is at `t` seconds: 0 at the start, 1 halfway (the end pose), 0 again at the
 * end. Smooth at both turns, as the preview's sine ease is.
 */
export function loopPhase(t: number, lengthS: number): number {
  if (!(lengthS > 0)) return 0;
  return (1 - Math.cos((2 * Math.PI * t) / lengthS)) / 2;
}

/** The still the preview holds under reduced motion: halfway, the move's end pose. */
export function posterTime(lengthS: number): number {
  return lengthS / 2;
}

/** How far the depth map lifts the photo's nearest point for a depth strength of 0 to 100. */
export function displacementFor(strength: number): number {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(strength) ? strength : 0));
  return (clamped / 100) * MAX_DISPLACEMENT;
}

/**
 * Where a point of the plane goes when lifted `lift` toward the rest camera along its ray:
 * it moves that far forward and closes in on the axis in proportion, so from the rest
 * position it covers the same pixel (the vertex shader does the same).
 */
export function liftAlongRay(point: { x: number; y: number }, lift: number): Vec3 {
  const shrink = 1 - lift / CAMERA_DISTANCE;
  return { x: point.x * shrink, y: point.y * shrink, z: lift };
}

const DEG = Math.PI / 180;

function vec(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return vec(a.x - b.x, a.y - b.y, a.z - b.z);
}

function add(a: Vec3, b: Vec3): Vec3 {
  return vec(a.x + b.x, a.y + b.y, a.z + b.z);
}

function scale(a: Vec3, k: number): Vec3 {
  return vec(a.x * k, a.y * k, a.z * k);
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}

function normalize(a: Vec3): Vec3 {
  const length = Math.hypot(a.x, a.y, a.z);
  return length > 0 ? scale(a, 1 / length) : a;
}

/** `v` turned by `angle` radians about the unit axis `k` (Rodrigues). */
function rotateAbout(v: Vec3, k: Vec3, angle: number): Vec3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return add(add(scale(v, cos), scale(cross(k, v), sin)), scale(k, dot(k, v) * (1 - cos)));
}

/** A pose from where the camera is, what it looks at and its roll (radians, positive turns left). */
function pose(position: Vec3, target: Vec3, roll = 0): CameraPose {
  const forward = normalize(sub(target, position));
  return { position, target, up: roll === 0 ? vec(0, 1, 0) : rotateAbout(vec(0, 1, 0), forward, roll) };
}

/**
 * Where the camera is `t` seconds into an ad of `lengthS` seconds. `s` runs 0 to 1 and back;
 * `swing` runs -1 to 1 and back, for the moves that pass through the middle.
 *
 * - Orbit: turns 8 degrees either side about the garment, so it shows a little of each side
 *   while the wall slides the other way (the mockup's layers part in opposite directions).
 * - Push in: moves 14% closer and back, rising slightly, as the mockup's layers grow.
 * - Float: rises and sinks with a slight tilt and a 1.5 degree roll, as the mockup's garment.
 * - Drift: slides sideways and a little down, looking straight ahead the whole time, so the
 *   near and far parts of the photo part the most.
 */
export function cameraPose(move: CameraMove, t: number, lengthS: number): CameraPose {
  const s = loopPhase(t, lengthS);
  const swing = 2 * s - 1;
  const d = CAMERA_DISTANCE;
  switch (move) {
    case "orbit": {
      const angle = 8 * DEG * swing;
      const radius = d - PIVOT_Z;
      return pose(vec(radius * Math.sin(angle), 0, PIVOT_Z + radius * Math.cos(angle)), vec(0, 0, PIVOT_Z));
    }
    case "push_in": {
      const distance = d * (1 - 0.14 * s);
      return pose(vec(0, 0.05 * s, distance), vec(0, 0.03 * s, 0));
    }
    case "float": {
      const y = 0.12 * swing;
      return pose(vec(0, y, d), vec(0, 0.5 * y, 0), -1.5 * DEG * s);
    }
    case "drift": {
      const x = 0.13 * swing;
      const y = -0.04 * swing;
      return pose(vec(x, y, d), vec(x, y, 0));
    }
  }
}

/** A box on the plane z = 0. */
export interface Extent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * The part of the plane at depth `z` (0 is the wall) the camera sees: where the four corners
 * of its view meet that plane, boxed. `aspect` is the frame's width over its height.
 */
export function viewOnPlane(camera: CameraPose, aspect: number, z = 0, fovDeg = FOV_DEG): Extent {
  const forward = normalize(sub(camera.target, camera.position));
  const right = normalize(cross(forward, camera.up));
  const up = cross(right, forward);
  const halfHeight = Math.tan((fovDeg * DEG) / 2);
  const halfWidth = halfHeight * aspect;
  const extent: Extent = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const ray = add(forward, add(scale(right, sx * halfWidth), scale(up, sy * halfHeight)));
      // Every move keeps the plane in front of the camera, so the ray always heads toward it.
      const along = (z - camera.position.z) / ray.z;
      const hit = add(camera.position, scale(ray, along));
      extent.minX = Math.min(extent.minX, hit.x);
      extent.maxX = Math.max(extent.maxX, hit.x);
      extent.minY = Math.min(extent.minY, hit.y);
      extent.maxY = Math.max(extent.maxY, hit.y);
    }
  }
  return extent;
}

/**
 * How far from the center the photo must reach on the wall, across and up, so no edge of it
 * ever shows during the move: the view sampled through the whole loop. A photo whose edge is
 * near (a hem at the bottom of the frame) has that edge lifted up to `lift` and drawn in
 * toward the axis, so the view is checked at the lifted depths too, against the edge as it
 * stands there.
 */
export function coverNeeded(
  move: CameraMove,
  aspect: number,
  lift = 0,
  samples = 120,
): { halfWidth: number; halfHeight: number } {
  let halfWidth = 0;
  let halfHeight = 0;
  const levels = lift > 0 ? [0, lift / 2, lift] : [0];
  // The shape of every move is the same at any length; one second's loop is enough.
  for (let i = 0; i <= samples; i++) {
    const camera = cameraPose(move, i / samples, 1);
    for (const level of levels) {
      const view = viewOnPlane(camera, aspect, level);
      const shrink = 1 - level / CAMERA_DISTANCE;
      halfWidth = Math.max(halfWidth, -view.minX / shrink, view.maxX / shrink);
      halfHeight = Math.max(halfHeight, -view.minY / shrink, view.maxY / shrink);
    }
  }
  return { halfWidth, halfHeight };
}

/** A little more than the moves need, so the photo's last row of pixels never shows. */
const COVER_MARGIN = 1.02;

/**
 * The plane the photo is drawn on: the photo's own proportions, just large enough to cover
 * what the move ever shows (as CSS object-fit: cover does for a still).
 */
export function photoPlane(
  cover: { halfWidth: number; halfHeight: number },
  photoAspect: number,
): { width: number; height: number } {
  const height = Math.max(2 * cover.halfHeight, (2 * cover.halfWidth) / photoAspect) * COVER_MARGIN;
  return { width: height * photoAspect, height };
}

/**
 * Where a point of the still frame (0 to 1 across and down, the rest pose) falls on the
 * photo (0 to 1 across and down), for reading the photo under the text.
 */
export function frameToPhoto(
  point: { x: number; y: number },
  frameAspect: number,
  plane: { width: number; height: number },
): { x: number; y: number } {
  const x = (point.x - 0.5) * 2 * frameAspect;
  const y = (point.y - 0.5) * 2;
  return { x: 0.5 + x / plane.width, y: 0.5 + y / plane.height };
}
