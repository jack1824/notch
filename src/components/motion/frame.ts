import { cx } from "@/lib/cx";

// The motion ad preview's frame, shared by MotionPreview and the space MotionPreviewDialog
// holds for it while the preview loads, so the dialog does not change size when it arrives.
// Not a client module: importing it does not load the preview.

// --motion-scale sizes the frame; the 300 x 533 composition inside is scaled by it.
export const FRAME_SIZES = {
  md: "[--motion-scale:1]",
  sm: "[--motion-scale:0.72]",
  // 150 x 267, pinned over the motion ad's settings in the phone sheet; 120 x 213 on
  // screens under 780px tall, so the settings keep room under it.
  xs: "[--motion-scale:0.5] [@media(max-height:779px)]:[--motion-scale:0.4]",
  // Steps down with the viewport so the preview fits in MotionPreviewDialog with its header
  // and camera moves, which take about 270px around the frame from 640px wide and 360px
  // below (the title and text wrap and the label stacks). By height the frame goes to 252,
  // 216, 180 or 150px wide; by width it also narrows on phones under 382px. Within each set
  // the ranges do not overlap, so no two steps compete, and the smaller of the two wins.
  fit: cx(
    "[--motion-scale:min(var(--fit-h),var(--fit-w))] [--fit-h:1] [--fit-w:1]",
    "[@media(min-width:640px)_and_(min-height:760px)_and_(max-height:839px)]:[--fit-h:0.84]",
    "[@media(min-width:640px)_and_(min-height:690px)_and_(max-height:759px)]:[--fit-h:0.72]",
    "[@media(min-width:640px)_and_(max-height:689px)]:[--fit-h:0.6]",
    "[@media(max-width:639px)_and_(min-height:845px)_and_(max-height:929px)]:[--fit-h:0.84]",
    "[@media(max-width:639px)_and_(min-height:780px)_and_(max-height:844px)]:[--fit-h:0.72]",
    "[@media(max-width:639px)_and_(min-height:715px)_and_(max-height:779px)]:[--fit-h:0.6]",
    "[@media(max-width:639px)_and_(max-height:714px)]:[--fit-h:0.5]",
    "[@media(min-width:340px)_and_(max-width:381px)]:[--fit-w:0.84]",
    "[@media(max-width:339px)]:[--fit-w:0.72]",
  ),
} as const;

export type MotionPreviewSize = keyof typeof FRAME_SIZES;

/** The frame over its caption. */
export const FRAME_STACK = "flex flex-col items-center gap-4";

/** The 9:16 frame at the current --motion-scale. */
export const FRAME_BOX =
  "relative h-[calc(533px*var(--motion-scale))] w-[calc(300px*var(--motion-scale))] shrink-0";

/** The 1:1 frame of the square format: as wide as the 9:16 frame and as tall as it is wide. */
export const FRAME_BOX_SQUARE =
  "relative h-[calc(300px*var(--motion-scale))] w-[calc(300px*var(--motion-scale))] shrink-0";

/** The mono "Preview | 9:16 | 10 s" line under the frame. */
export const FRAME_CAPTION = "font-mono text-12 leading-[normal]";
