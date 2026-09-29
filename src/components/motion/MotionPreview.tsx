"use client";

import { useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { GARMENT_PATHS, type Garment } from "@/components/ui/GarmentPlaceholder";
import { relativeLuminance } from "@/lib/color";
import { cx } from "@/lib/cx";
import { MOTION_QUERIES, NOTCH_EASE, gsap, useGSAP } from "@/lib/gsap";
import type { AdFormat, CameraMove, Hex } from "@/lib/types";
import {
  FRAME_BOX,
  FRAME_BOX_SQUARE,
  FRAME_CAPTION,
  FRAME_SIZES,
  FRAME_STACK,
  type MotionPreviewSize,
} from "./frame";
import { CAMERA_MOVES } from "./moves";

// The 9:16 motion ad preview (docs/SCREENS.md §9, MotionAd.dc.html:41-57): three layers, a
// background with a floor band, the garment and the text, each moved by a camera move so
// the garment seems to stand off the wall. This is the CSS and GSAP parallax preview; the
// depth-based ad renders in three.js in M7. Used by "Turn in 3D" on the homepage (in
// MotionPreviewDialog) and by the motion ad tool.
//
// The composition is drawn once at the mockup's 300 x 533 and scaled as a whole for the
// smaller sizes, as a video would be, so every offset, type size and camera move keeps its
// proportions. The camera moves (CAMERA_MOVES) and the frame sizes live in plain modules,
// ./moves and ./frame, so server components and MotionPreviewDialog can use them without
// loading this one.
//
// The motion ad tool adds two settings. Depth strength scales how far the layers move (60,
// the default, is the mockup's poses). The square format frames the scene at 300 x 300
// with the garment centered above the text, while the text and the credit keep to the
// square's own edges, as an overlay on a video would.

/** Ad lengths in seconds (SCREENS.md §9). */
export type MotionLength = 6 | 10 | 15;

interface Pose {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  rotationY: number;
}

const REST: Pose = { x: 0, y: 0, scale: 1, rotation: 0, rotationY: 0 };

/**
 * Where each layer (background, garment, text) ends up for each move, from the transforms in
 * MotionAd.dc.html:102-105. Where the mockup scales before it translates ("scale(1.14)
 * translateY(-6px)"), the translation is multiplied out (-6.84), because GSAP always
 * translates first. The mockup sets no perspective, so Orbit's rotateY(8deg) stays as
 * subtle as it is there.
 */
const POSES: Record<CameraMove, readonly [Partial<Pose>, Partial<Pose>, Partial<Pose>]> = {
  orbit: [{ x: -18, scale: 1.06 }, { x: 10, rotationY: 8 }, { x: 18 }],
  push_in: [{ scale: 1.02 }, { y: -6.84, scale: 1.14 }, { y: 12, scale: 1.2 }],
  float: [{ y: 8 }, { y: -14, rotation: -1.5 }, { y: -4 }],
  drift: [{ x: -10, y: 6, scale: 1.04 }, { x: 12, y: -4 }, { x: 20, y: -2 }],
};

function endPose(move: CameraMove, layer: number): Pose {
  return { ...REST, ...POSES[move][layer] };
}

/** The depth strength the mockup's poses are drawn at. */
const DEFAULT_DEPTH = 60;

/**
 * How far the layers move for a depth strength of 0 to 100, as a multiple of the mockup's
 * poses: 1 at 60, 1.6 at 100 and 0.1 at 0, so the frame never goes quite still.
 */
function depthFactor(depth: number): number {
  const clamped = Math.min(100, Math.max(0, depth));
  return 0.1 + (0.9 * clamped) / DEFAULT_DEPTH;
}

/** A pose moved `factor` times as far from rest. */
function scalePose({ x, y, scale, rotation, rotationY }: Pose, factor: number): Pose {
  return {
    x: x * factor,
    y: y * factor,
    scale: 1 + (scale - 1) * factor,
    rotation: rotation * factor,
    rotationY: rotationY * factor,
  };
}

/** The pose as GSAP vars. Scale goes in as scaleX and scaleY, the names the modifiers use. */
function poseVars({ x, y, scale, rotation, rotationY }: Pose) {
  return { x, y, scaleX: scale, scaleY: scale, rotation, rotationY };
}

/**
 * GSAP modifiers that apply the depth factor as each frame renders: the timelines tween the
 * mockup's poses and the layers show them scaled. The factor is read live, so a new depth
 * strength shows at once, even halfway through a loop. Transform values arrive with their
 * unit ("18px", "8deg"); scale arrives as a number.
 */
function depthModifiers(factor: { value: number }) {
  const offset = (unit: "px" | "deg") => (value: number | string) =>
    `${parseFloat(String(value)) * factor.value}${unit}`;
  const zoom = (value: number | string) => 1 + (parseFloat(String(value)) - 1) * factor.value;
  return {
    x: offset("px"),
    y: offset("px"),
    rotation: offset("deg"),
    rotationY: offset("deg"),
    scaleX: zoom,
    scaleY: zoom,
  };
}

/** The same pose as a CSS transform, in GSAP's order, for the reduced-motion still. */
function poseTransform({ x, y, scale, rotation, rotationY }: Pose): string {
  return `translate(${x}px, ${y}px) rotate(${rotation}deg) rotateY(${rotationY}deg) scale(${scale})`;
}

/** Where a layer is right now, so a new move starts from there instead of snapping back. */
function readPose(el: Element): Pose {
  const get = (property: keyof Pose | "scaleX") => Number(gsap.getProperty(el, property));
  return {
    x: get("x"),
    y: get("y"),
    scale: get("scaleX"),
    rotation: get("rotation"),
    rotationY: get("rotationY"),
  };
}

/** How long the move takes to settle on a new end pose: the mockup's .lyr transition. */
const RETARGET_SECONDS = 0.6;

// The backdrop is derived from the garment color, so every garment gets a matching set. The
// wall is the color mixed into a warm charcoal; the frame and the floor are the wall mixed
// with night. The charcoal and the percentages are fitted to the mockup's Madder red set
// (wall #5A3A31, frame #3B2A26, floor #2E211D): the wall comes out exact, the frame and
// floor within a shade. A dark garment such as Moss stays a silhouette against a lighter
// wall, and a light one such as Turmeric sits on a darker olive.
const STAGE_CHARCOAL: Hex = "#3C3934";
/** The charcoal's oklab lightness. */
const CHARCOAL_L = 0.347;
/** The color's share of the wall, from the mockup. */
const WALL_SHARE = 0.35;
/**
 * The lightest the wall may get (oklab lightness), so the credit, white at 75%, keeps 4.5:1
 * on it. Only light garments (Turmeric, Raw khadi, white) reach it; their share of the wall
 * drops so the wall stops there (4.7:1 for every mock color and for pure white).
 */
const WALL_MAX_L = 0.47;

function backdrop(color: Hex) {
  // Oklab lightness is within about 0.01 of the cube root of relative luminance.
  const lightness = Math.cbrt(relativeLuminance(color));
  const share =
    lightness <= CHARCOAL_L
      ? WALL_SHARE
      : Math.min(WALL_SHARE, (WALL_MAX_L - CHARCOAL_L) / (lightness - CHARCOAL_L));
  const wall = `color-mix(in oklab, ${color} ${(share * 100).toFixed(1)}%, ${STAGE_CHARCOAL})`;
  return {
    wall,
    frame: `color-mix(in oklab, ${wall} 55%, var(--night))`,
    floor: `color-mix(in oklab, ${wall} 32%, var(--night))`,
  };
}

// Fixed values from the mockup (MotionAd.dc.html:46-54). They are part of the picture, like
// a student color, so they are set inline and do not follow the theme.
const GARMENT_STROKE = "#E9C9A8";
const GARMENT_SHADOW = "drop-shadow(0 18px 24px rgba(0, 0, 0, 0.45))";
/** The same shadow for the square format's garment, drawn at 0.64. */
const GARMENT_SHADOW_SQUARE = "drop-shadow(0 11.5px 15.4px rgba(0, 0, 0, 0.45))";
const TITLE_COLOR = "#F4EDE4";
const SUBTITLE_COLOR = "#E9D9C8";
const CREDIT_COLOR = "rgba(255, 255, 255, 0.75)";

export interface MotionPreviewProps
  extends Omit<ComponentProps<"div">, "children" | "color" | "title"> {
  garment: Garment;
  /** The garment color, e.g. "#8E3328". The backdrop is derived from it. */
  color: Hex;
  /** The text on the ad, in serif ("Monsoon"). */
  title: string;
  /** The small line under it ("Aditi Rao, textile design"). */
  subtitle?: string;
  move: CameraMove;
  /** The small "Made with Notch" credit, top right. Default true, as in the tool. */
  credit?: boolean;
  /** One loop, out and back, takes about this long. Default 10. */
  lengthSeconds?: MotionLength;
  /**
   * `md` is the mockup's 300 x 533 frame (default), `sm` 216 x 384, and `fit` steps from
   * 300 down to 150 wide as the viewport gets shorter or narrower, for MotionPreviewDialog.
   */
  size?: MotionPreviewSize;
  /**
   * Depth strength, 0 to 100: how far the layers move. Default 60, the mockup's poses; 0
   * leaves them almost still and 100 moves them 1.6 times as far. A change eases in over
   * the move's settle time, without restarting the loop.
   */
  depth?: number;
  /**
   * `reel` and `story` are 9:16 (default `reel`). `square` makes the frame 300 x 300 with
   * the garment centered above the text, keeps the text and credit on the square's edges
   * and captions it 1:1.
   */
  format?: AdFormat;
}

/**
 * The 9:16 preview frame, looping its camera move, with the mono "Preview | 9:16 | 10 s"
 * caption below. Place it on a dark stage (bg-night with data-surface="dark", as in the
 * mockup) so the caption's ink-2 reads light. Changing `move` eases from wherever the layers
 * are to the new end pose, then the loop carries on; changing `lengthSeconds` changes the
 * speed and `depth` the distance, both without a jump. Only transforms animate. With
 * reduced motion there is no loop: the layers hold the move's end pose, and a new move or
 * depth is shown at once.
 */
export function MotionPreview({
  garment,
  color,
  title,
  subtitle,
  move,
  credit = true,
  lengthSeconds = 10,
  size = "md",
  depth = DEFAULT_DEPTH,
  format = "reel",
  className,
  ...props
}: MotionPreviewProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const midRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<HTMLDivElement>(null);
  // The loop's matchMedia, reverted by hand when the move changes, and the loop itself, so
  // a new length can change its speed.
  const motionRef = useRef<gsap.MatchMedia | null>(null);
  const loopRef = useRef<gsap.core.Timeline | null>(null);
  const lengthRef = useRef<number>(lengthSeconds);
  // The depth factor the modifiers read on every frame, and the modifiers themselves. Both
  // stay the same object for the component's life, so a tween can ease the factor's value
  // under a running loop. Never read during render.
  const [factor] = useState(() => ({ value: depthFactor(depth) }));
  const [modifiers] = useState(() => depthModifiers(factor));

  useGSAP(
    () => {
      const bg = bgRef.current;
      const mid = midRef.current;
      const fg = fgRef.current;
      if (!bg || !mid || !fg) return;
      const layers = [bg, mid, fg];

      // On a change of move, take the current pose before reverting the old loop (which
      // puts the layers back to rest) and set it again at once, in the same frame. The
      // layers show the pose scaled by the depth factor, so it is read back unscaled.
      let from: Pose[] | null = motionRef.current
        ? layers.map((layer) => scalePose(readPose(layer), 1 / factor.value))
        : null;
      motionRef.current?.revert();

      const mm = gsap.matchMedia();
      motionRef.current = mm;

      // Reduced motion needs no code: the layers' motion-reduce class shows the end pose.
      mm.add(MOTION_QUERIES.motionOk, () => {
        // Rest to the end pose and back, forever. Each half is 0.5 in timeline time and
        // the time scale stretches a full cycle to the ad's length. sine.inOut is smooth
        // at both turns; the one-directional Notch ease would jolt as the loop reverses.
        const loop = gsap.timeline({
          paused: true,
          repeat: -1,
          yoyo: true,
          defaults: { duration: 0.5, ease: "sine.inOut", immediateRender: false },
        });
        layers.forEach((layer, i) =>
          loop.fromTo(layer, poseVars(REST), { ...poseVars(endPose(move, i)), modifiers }, 0),
        );
        loop.timeScale(1 / lengthRef.current);
        loopRef.current = loop;

        if (!from) {
          loop.play(0);
        } else {
          // Ease to the new end pose on the Notch ease, as the mockup's layers do, then
          // carry on from there with the loop heading back to rest. fromTo renders the
          // start at once, where the old move left the layers.
          const start = from;
          const intro = gsap.timeline({
            defaults: { duration: RETARGET_SECONDS, ease: NOTCH_EASE },
            onComplete: () => void loop.totalTime(0.5).play(),
          });
          layers.forEach((layer, i) => {
            intro.fromTo(layer, poseVars(start[i]), { ...poseVars(endPose(move, i)), modifiers }, 0);
          });
          // If reduced motion is switched off later, the loop starts again from rest.
          from = null;
        }

        return () => {
          loopRef.current = null;
        };
      });

      // Runs on unmount only (and React's development remount), so a fresh mount starts
      // from rest rather than easing in as if the move had changed.
      return () => {
        motionRef.current = null;
      };
    },
    { scope: frameRef, dependencies: [move] },
  );

  useGSAP(
    () => {
      lengthRef.current = lengthSeconds;
      const loop = loopRef.current;
      if (loop && loop.timeScale() !== 1 / lengthSeconds) {
        gsap.to(loop, {
          timeScale: 1 / lengthSeconds,
          duration: RETARGET_SECONDS,
          ease: NOTCH_EASE,
          overwrite: true,
        });
      }
    },
    { dependencies: [lengthSeconds] },
  );

  useGSAP(
    () => {
      const next = depthFactor(depth);
      if (factor.value !== next) {
        gsap.to(factor, { value: next, duration: RETARGET_SECONDS, ease: NOTCH_EASE, overwrite: true });
      }
    },
    { dependencies: [depth] },
  );

  const { wall, frame, floor } = backdrop(color);
  const square = format === "square";
  const ratio = square ? "1:1" : "9:16";
  const moveLabel = CAMERA_MOVES.find((option) => option.value === move)?.label ?? move;
  const layerClass = "will-change-transform motion-reduce:transform-(--pose)";
  const poseStyle = (layer: number) =>
    ({ "--pose": poseTransform(scalePose(endPose(move, layer), depthFactor(depth))) }) as CSSProperties;

  return (
    <div {...props} className={cx(FRAME_STACK, FRAME_SIZES[size], className)}>
      <div
        ref={frameRef}
        role="img"
        aria-label={`Preview of a ${ratio} motion ad${title ? ` of ${title}` : ""}, ${moveLabel.toLowerCase()} camera move, ${lengthSeconds} seconds`}
        className={cx(square ? FRAME_BOX_SQUARE : FRAME_BOX, "overflow-hidden")}
        style={{ backgroundColor: frame }}
      >
        {/* The square format keeps the same layers and frames them closer to the floor: the
            composition moves up 118px and the garment is drawn at 0.64 about the same center
            (its box and shadow sized down; GSAP folds a CSS scale into its own transform), so
            it stands 22 to 201 in the square, and the text and credit keep to the square's
            own edges (28px from its bottom, 12px from its top). A straight crop would cut the
            text off or run it over the garment. */}
        <div
          className={cx(
            "absolute top-0 left-0 h-[533px] w-[300px] origin-top-left",
            square
              ? "transform-[scale(var(--motion-scale))_translateY(-118px)]"
              : "transform-[scale(var(--motion-scale))]",
          )}
        >
          <div
            ref={bgRef}
            className={cx("absolute -inset-10", layerClass)}
            style={{ backgroundColor: wall, ...poseStyle(0) }}
          >
            <div className="absolute inset-x-0 bottom-0 h-[45%]" style={{ backgroundColor: floor }} />
          </div>

          <div
            ref={midRef}
            className={cx(
              "absolute",
              square ? "top-[140px] left-[86px] h-[179.2px] w-[128px]" : "top-[90px] left-[50px] h-[280px] w-[200px]",
              layerClass,
            )}
            style={{ filter: square ? GARMENT_SHADOW_SQUARE : GARMENT_SHADOW, ...poseStyle(1) }}
          >
            <svg
              viewBox="0 0 100 140"
              width={square ? 128 : 200}
              height={square ? 179.2 : 280}
              aria-hidden="true"
              className="block"
            >
              <path
                d={GARMENT_PATHS[garment].outline}
                fill={color}
                stroke={GARMENT_STROKE}
                strokeWidth={0.6}
              />
            </svg>
          </div>

          {/* The text scales from its bottom-left corner, not its center as in the mockup:
              Push in's scale(1.2) about the center pushed the first letters past the frame's
              left edge. */}
          <div
            ref={fgRef}
            className={cx(
              "absolute right-5 left-5 flex origin-bottom-left flex-col gap-1",
              square ? "bottom-[143px]" : "bottom-7",
              layerClass,
            )}
            style={poseStyle(2)}
          >
            <span className="font-serif text-34 leading-none" style={{ color: TITLE_COLOR }}>
              {title}
            </span>
            {subtitle ? (
              <span className="text-12 leading-[normal]" style={{ color: SUBTITLE_COLOR }}>
                {subtitle}
              </span>
            ) : null}
          </div>

          {credit ? (
            <span
              className={cx("absolute right-3 text-11 leading-[normal]", square ? "top-[130px]" : "top-3")}
              style={{ color: CREDIT_COLOR }}
            >
              Made with Notch
            </span>
          ) : null}
        </div>
      </div>

      {/* The frame's label already says all of this, so screen readers skip the caption. */}
      <p aria-hidden="true" className={cx(FRAME_CAPTION, "text-ink-2")}>
        {square ? <>Preview | 1:1 | {lengthSeconds} s</> : <>Preview | 9:16 | {lengthSeconds} s</>}
      </p>
    </div>
  );
}
