import { layoutShift, straightBlock } from "./layout";
import type { RepeatGeometry } from "./types";

// Real-size math for the Repeat Maker (docs/BRANCH_AI_PLAN.md §4.1: tile size in cm, export
// at a chosen DPI, default 300) and the resolution rule of the print check (§6.1: "effective
// DPI = pixels / (tile cm / 2.54)"). The mockup's resolution line is reproduced exactly:
// "32 cm at 300 DPI, 3780 x 3780 px" (RepeatMaker.dc.html:141, Math.round(size / 2.54 * 300)).
//
// Exports round the tile to whole pixels and, for half-drop and brick, to an even number of
// pixels, so the drop or step lands on a whole pixel and the straight-repeat block closes
// exactly (an odd 3307 px tile would drop 1653.5 px). The change is under one pixel per
// side, a 0.03% change in size.

export const CM_PER_INCH = 2.54;
export const DEFAULT_DPI = 300;

/** The largest canvas a browser can draw: the longest side and the most pixels, in px. */
export interface CanvasLimits {
  maxSide: number;
  maxArea: number;
}

/**
 * Canvas limits as measured by the canvas-size project (github.com/jhildenbiddle/canvas-size,
 * "Test Results"). The export renders in a worker on an OffscreenCanvas (§4.1), which has the
 * same limits as a canvas element.
 *
 *   ios    Mobile Safari 9+, which every iPhone and iPad browser uses: 4096 x 4096 in area
 *          (16,777,216 px), so a 300 DPI tile can be at most about 34 cm square.
 *   other  every other current browser, at the smallest values measured: sides up to
 *          32,767 px (Firefox), and 10,836 x 10,836 in area (117,418,896 px, Chrome on
 *          Android 6; desktop Chrome, Edge and Safari allow 16,384 x 16,384).
 *
 * Phones with little memory can fail below these limits; the UI should still catch a failed
 * export (toBlob giving null) and say so. Pick the limits with canvasLimitsFor.
 */
export const CANVAS_LIMITS = {
  ios: { maxSide: 4_194_303, maxArea: 16_777_216 },
  other: { maxSide: 32_767, maxArea: 117_418_896 },
} as const satisfies Record<string, CanvasLimits>;

/**
 * The canvas limits for the browser the student is using, from navigator.userAgent and
 * navigator.maxTouchPoints (iPadOS reports itself as a Mac, so a Mac with a touch screen is
 * an iPad).
 */
export function canvasLimitsFor({ userAgent, maxTouchPoints = 0 }: { userAgent: string; maxTouchPoints?: number }): CanvasLimits {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return ios ? CANVAS_LIMITS.ios : CANVAS_LIMITS.other;
}

export function cmToInches(cm: number): number {
  return cm / CM_PER_INCH;
}

export function inchesToCm(inches: number): number {
  return inches * CM_PER_INCH;
}

/** Pixels for a length printed at `dpi`, rounded to the nearest pixel: cmToPx(32, 300) = 3780. */
export function cmToPx(cm: number, dpi: number): number {
  return Math.round((cm / CM_PER_INCH) * dpi);
}

/** The printed length of `px` pixels at `dpi`, in cm. */
export function pxToCm(px: number, dpi: number): number {
  return (px / dpi) * CM_PER_INCH;
}

/**
 * Effective DPI of `px` pixels printed `cm` long (§6.1). Not rounded; checks round it to a
 * whole DPI before comparing, so a 28 cm tile of 3307 px (299.97 DPI) counts as 300.
 */
export function effectiveDpi(px: number, cm: number): number {
  if (!(cm > 0) || !(px > 0)) return 0;
  return px / (cm / CM_PER_INCH);
}

/** True when a canvas of this size can be drawn within `limits` (default: every browser but iOS). */
export function fitsCanvas(widthPx: number, heightPx: number, limits: CanvasLimits = CANVAS_LIMITS.other): boolean {
  return widthPx <= limits.maxSide && heightPx <= limits.maxSide && widthPx * heightPx <= limits.maxArea;
}

export interface RepeatSize extends RepeatGeometry {
  tileWidthCm: number;
  tileHeightCm: number;
  /** Default 300. */
  dpi?: number;
  /** The browser's canvas limits (canvasLimitsFor). Default CANVAS_LIMITS.other. */
  canvas?: CanvasLimits;
}

export interface ExportPixels {
  /** One tile, in whole pixels (even for half-drop height and brick width). */
  widthPx: number;
  heightPx: number;
  /** The drop (down, per column) and step (across, per row) in whole pixels. */
  dropPx: number;
  stepPx: number;
  /** The DPI each axis really gets after rounding to whole pixels. */
  dpiX: number;
  dpiY: number;
  /** The tile size in inches, for printers that work in inches. */
  widthIn: number;
  heightIn: number;
  /**
   * The straight-repeat block ("tile only" file for printers that only repeat straight):
   * how many tiles across and down, and its size. Null when a custom offset needs a block of
   * more than 16 tiles.
   */
  block: { columns: number; rows: number; widthPx: number; heightPx: number; widthCm: number; heightCm: number } | null;
  /** Whether the single tile, and the block, fit the browser's canvas (spec.canvas). */
  tileFitsCanvas: boolean;
  blockFitsCanvas: boolean;
}

/** Pixel sizes for a real-size export of one tile and of its straight-repeat block. */
export function exportPixels(spec: RepeatSize): ExportPixels {
  const dpi = spec.dpi ?? DEFAULT_DPI;
  const exactW = (spec.tileWidthCm / CM_PER_INCH) * dpi;
  const exactH = (spec.tileHeightCm / CM_PER_INCH) * dpi;
  const { drop, step } = layoutShift(spec);
  // Half-drop and brick need an even side; other drops and steps round to the nearest pixel.
  const widthPx = step === 0.5 ? nearestEven(exactW) : Math.max(1, Math.round(exactW));
  const heightPx = drop === 0.5 ? nearestEven(exactH) : Math.max(1, Math.round(exactH));
  const dropPx = Math.round(drop * heightPx) % heightPx;
  const stepPx = Math.round(step * widthPx) % widthPx;
  const tiles = straightBlock(spec.layout, { widthPx, heightPx, dropPx, stepPx });
  const block = tiles && {
    ...tiles,
    widthPx: tiles.columns * widthPx,
    heightPx: tiles.rows * heightPx,
    widthCm: tiles.columns * spec.tileWidthCm,
    heightCm: tiles.rows * spec.tileHeightCm,
  };
  return {
    widthPx,
    heightPx,
    dropPx,
    stepPx,
    dpiX: effectiveDpi(widthPx, spec.tileWidthCm),
    dpiY: effectiveDpi(heightPx, spec.tileHeightCm),
    widthIn: cmToInches(spec.tileWidthCm),
    heightIn: cmToInches(spec.tileHeightCm),
    block,
    tileFitsCanvas: fitsCanvas(widthPx, heightPx, spec.canvas),
    blockFitsCanvas: block !== null && fitsCanvas(block.widthPx, block.heightPx, spec.canvas),
  };
}

function nearestEven(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

/**
 * What is wrong with the repeat settings, as plain sentences for the settings pane (empty
 * when the settings can be drawn and exported). The tile must have a size, a custom repeat
 * uses a drop or a step (not both, see layout.ts), and the tile must fit the canvas of the
 * student's browser (spec.canvas from canvasLimitsFor; by default every browser but iOS, where
 * the mockup's 28, 32 and 37.3 cm tiles all fit at 300 DPI). The straight-repeat block is not
 * checked: when it does not fit (exportPixels' blockFitsCanvas), the UI exports the tile alone.
 */
export function validateRepeatSpec(spec: RepeatSize): string[] {
  const problems: string[] = [];
  const dpi = spec.dpi ?? DEFAULT_DPI;
  if (!(spec.tileWidthCm > 0)) problems.push("Enter a tile width above 0 cm.");
  if (!(spec.tileHeightCm > 0)) problems.push("Enter a tile height above 0 cm.");
  if (!(dpi > 0) || !Number.isInteger(dpi)) problems.push("Enter a DPI as a whole number above 0, such as 300.");
  if (spec.layout === "custom") {
    const { offsetXPct = 0, offsetYPct = 0 } = spec;
    if (!(offsetYPct >= 0 && offsetYPct <= 100)) problems.push("Enter a drop between 0 and 100%.");
    if (!(offsetXPct >= 0 && offsetXPct <= 100)) problems.push("Enter a step between 0 and 100%.");
    if (offsetXPct % 100 !== 0 && offsetYPct % 100 !== 0) {
      problems.push("Use a drop or a step, not both. Set one of them to 0%.");
    }
  }
  if (problems.length > 0) return problems;

  const pixels = exportPixels(spec);
  if (!pixels.tileFitsCanvas) {
    // A phone or tablet below the limits of other browsers can hand the export to a laptop.
    const smallDevice = (spec.canvas?.maxArea ?? CANVAS_LIMITS.other.maxArea) < CANVAS_LIMITS.other.maxArea;
    problems.push(
      `At ${dpi} DPI this tile is ${pixels.widthPx} x ${pixels.heightPx} px, more than this device can draw. Use a smaller tile or a lower DPI${smallDevice ? ", or export it on a laptop" : ""}.`,
    );
  }
  return problems;
}

/**
 * Preview zoom in screen px per cm: the mockup's 3.75 (RepeatMaker.dc.html:118, 32 cm → 120
 * px), or smaller when that would show fewer than `minTiles` tiles each way (the plan's
 * "at least 3 x 3", §4.1).
 */
export function previewPxPerCm(input: {
  tileWidthCm: number;
  tileHeightCm: number;
  viewWidth: number;
  viewHeight: number;
  minTiles?: number;
  maxPxPerCm?: number;
}): number {
  const { tileWidthCm, tileHeightCm, viewWidth, viewHeight, minTiles = 3, maxPxPerCm = 3.75 } = input;
  if (!(tileWidthCm > 0) || !(tileHeightCm > 0) || !(viewWidth > 0) || !(viewHeight > 0)) return maxPxPerCm;
  return Math.min(maxPxPerCm, viewWidth / (minTiles * tileWidthCm), viewHeight / (minTiles * tileHeightCm));
}

/** "32 x 32 cm", "28 x 37.3 cm": the mono size line under the preview (RepeatMaker.dc.html:68). */
export function formatTileSize(widthCm: number, heightCm: number): string {
  return `${formatCm(widthCm)} x ${formatCm(heightCm)} cm`;
}

/** A length in cm with at most one decimal and no trailing ".0": 37.333 → "37.3", 28 → "28". */
export function formatCm(cm: number): string {
  return String(Math.round(cm * 10) / 10);
}
