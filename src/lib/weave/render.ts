import { hexToRgb } from "../color";
import type { Hex } from "../types";
import { drawdown, drawdownColors, type Drawdown } from "./drawdown";
import type { Draft } from "./types";

// Pixels for the PNG exports (docs/SCREENS.md §18, line 258: "Export PNG (drawdown and full
// draft)"; docs/BRANCH_AI_PLAN.md §4.3, line 122). Each function returns an RGBA buffer the UI
// puts into an ImageData and a canvas to encode as PNG; nothing here touches the DOM.
//
// - `renderDrawdown`: the cloth alone, `cellSize` pixels per thread crossing, warp color where
//   the warp is on top and weft color elsewhere (WeaveStudio.dc.html:131). No grid by default,
//   so it reads as fabric, like the mockup's "Fabric preview" (line 80-82).
// - `renderFullDraft`: the four grids as the mockup's work area lays them out (lines 47-76):
//   threading above the drawdown, tie-up above the treadling on the right, the highest shaft at
//   the top row, end 1 at the left, pick 1 at the top. Grids keep the mockup's look: 13px
//   cells, 1px #C9CBC3 lines, a 1px #9FA29A border, #17181F marks on #F7F7F4 (lines 20, 116,
//   119-123), on the paper color (line 13). They sit 14px apart side by side (the rows' gap,
//   lines 48 and 62) and 6px apart top to bottom (the work area's column gap, line 47: the top
//   row's labels sit above its grids and the bottom row's below, so only that gap is between
//   them). Labels are left to the UI, which can place them with `fullDraftLayout`.
//
// Size limits: an image may have at most 16,777,216 pixels (4096 x 4096) and 32,767 on a
// side. Those are the smallest common canvas limits: Safari on iPhone and iPad (every iOS
// browser uses it) caps a canvas's area there, and Firefox caps each side (MDN, <canvas>,
// "Maximum canvas size"; the canvas-size project's test results). A larger canvas comes out
// blank, so these functions refuse to make one.

export interface RgbaImage {
  width: number;
  height: number;
  /** width x height x 4 bytes, rows top to bottom, RGBA. */
  data: Uint8ClampedArray;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The mockup's grid colors (WeaveStudio.dc.html:13, 20 and 119). */
export const DRAFT_COLORS = {
  mark: "#17181F",
  empty: "#F7F7F4",
  line: "#C9CBC3",
  border: "#9FA29A",
  background: "#EFF0EB",
} as const satisfies Record<string, Hex>;

/** The mockup's cell (WeaveStudio.dc.html:116). */
export const MOCKUP_CELL_SIZE = 13;
/** The mockup's space between grids side by side (lines 48 and 62). */
export const MOCKUP_GAP_X = 14;
/** The mockup's space between the top and bottom grids (line 47). */
export const MOCKUP_GAP_Y = 6;

/** The most pixels an image may have: 4096 x 4096, the canvas limit on iPhone and iPad. */
export const MAX_IMAGE_PIXELS = 16_777_216;
/** The longest side an image may have: Firefox's canvas limit. */
export const MAX_IMAGE_SIDE = 32_767;

export interface DrawdownImageOptions {
  /** Pixels per cell, a whole number from 1. Default 13, the mockup's. */
  cellSize?: number;
  /** Draw the grid lines and border of the editor. Default false. */
  grid?: boolean;
}

export interface FullDraftImageOptions {
  /** Pixels per cell, a whole number from 1. Default 13. */
  cellSize?: number;
  /** Pixels between the grids side by side. Default 14, the mockup's. */
  gapX?: number;
  /** Pixels between the top grids and the bottom ones. Default 6, the mockup's. */
  gapY?: number;
  /** Behind and between the grids. Default the paper color. */
  background?: Hex;
}

export interface FullDraftLayout {
  width: number;
  height: number;
  cellSize: number;
  threading: Rect;
  tieup: Rect;
  drawdown: Rect;
  treadling: Rect;
}

function wholeAtLeast(value: number, min: number, label: string): number {
  const n = Math.round(value);
  if (!Number.isFinite(n) || n < min) throw new RangeError(`${label} must be a whole number of at least ${min}.`);
  return n;
}

/** Span in pixels of a run of `n` cells; with a grid, 1px lines between and a 1px border. */
function span(n: number, cell: number, grid: boolean): number {
  if (n <= 0) return 0;
  return grid ? n * cell + (n - 1) + 2 : n * cell;
}

function fits(width: number, height: number): boolean {
  return width * height <= MAX_IMAGE_PIXELS && width <= MAX_IMAGE_SIDE && height <= MAX_IMAGE_SIDE;
}

function checkSize(width: number, height: number) {
  if (!fits(width, height)) {
    throw new RangeError("This image would be too large to make. Choose a smaller cell size.");
  }
}

/** One RGBA pixel packed in the platform's byte order, so a Uint32Array view can fill it. */
function packColor(hex: Hex): number {
  const [r, g, b] = hexToRgb(hex);
  return new Uint32Array(new Uint8ClampedArray([r, g, b, 255]).buffer)[0];
}

class Pixels {
  readonly data: Uint8ClampedArray;
  private readonly words: Uint32Array;
  private readonly cache = new Map<string, number>();

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
    this.words = new Uint32Array(this.data.buffer);
  }

  color(hex: Hex): number {
    let packed = this.cache.get(hex);
    if (packed === undefined) {
      packed = packColor(hex);
      this.cache.set(hex, packed);
    }
    return packed;
  }

  fill(x: number, y: number, w: number, h: number, hex: Hex) {
    const value = this.color(hex);
    for (let row = y; row < y + h; row++) {
      const start = row * this.width + x;
      this.words.fill(value, start, start + w);
    }
  }

  /** A block of cols x rows cells at (x, y). */
  cells(x: number, y: number, cols: number, rows: number, cell: number, grid: boolean, colorOf: (c: number, r: number) => Hex) {
    if (cols <= 0 || rows <= 0) return;
    const step = grid ? cell + 1 : cell;
    const inset = grid ? 1 : 0;
    if (grid) {
      const w = span(cols, cell, true);
      const h = span(rows, cell, true);
      this.fill(x, y, w, h, DRAFT_COLORS.border);
      this.fill(x + 1, y + 1, w - 2, h - 2, DRAFT_COLORS.line);
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.fill(x + inset + c * step, y + inset + r * step, cell, cell, colorOf(c, r));
      }
    }
  }

  image(): RgbaImage {
    return { width: this.width, height: this.height, data: this.data };
  }
}

/** The drawdown as pixels. Pass a drawdown already computed to skip working it out again. */
export function renderDrawdown(draft: Draft, options: DrawdownImageOptions = {}, cells?: Drawdown): RgbaImage {
  const cell = wholeAtLeast(options.cellSize ?? MOCKUP_CELL_SIZE, 1, "The cell size");
  const grid = options.grid ?? false;
  const ends = draft.threading.length;
  const picks = draft.treadling.length;
  const width = span(ends, cell, grid);
  const height = span(picks, cell, grid);
  checkSize(width, height);
  const colors = drawdownColors(draft, cells ?? drawdown(draft));
  const pixels = new Pixels(width, height);
  pixels.cells(0, 0, ends, picks, cell, grid, (c, r) => colors[r][c]);
  return pixels.image();
}

/** Where each grid sits in the full draft image, for labels or hit areas. */
export function fullDraftLayout(draft: Draft, options: FullDraftImageOptions = {}): FullDraftLayout {
  const cell = wholeAtLeast(options.cellSize ?? MOCKUP_CELL_SIZE, 1, "The cell size");
  const gapX = wholeAtLeast(options.gapX ?? MOCKUP_GAP_X, 0, "The gap");
  const gapY = wholeAtLeast(options.gapY ?? MOCKUP_GAP_Y, 0, "The gap");
  const left = span(draft.threading.length, cell, true);
  const right = span(draft.treadles, cell, true);
  const top = span(draft.shafts, cell, true);
  const bottom = span(draft.treadling.length, cell, true);
  return {
    width: left + gapX + right,
    height: top + gapY + bottom,
    cellSize: cell,
    threading: { x: 0, y: 0, width: left, height: top },
    tieup: { x: left + gapX, y: 0, width: right, height: top },
    drawdown: { x: 0, y: top + gapY, width: left, height: bottom },
    treadling: { x: left + gapX, y: top + gapY, width: right, height: bottom },
  };
}

/** Threading, tie-up, treadling and drawdown in one image, laid out like the editor. */
export function renderFullDraft(draft: Draft, options: FullDraftImageOptions = {}, cells?: Drawdown): RgbaImage {
  const layout = fullDraftLayout(draft, options);
  checkSize(layout.width, layout.height);
  const cell = layout.cellSize;
  const { shafts, treadles, threading, tieup, treadling } = draft;
  const pixels = new Pixels(layout.width, layout.height);
  pixels.fill(0, 0, layout.width, layout.height, options.background ?? DRAFT_COLORS.background);
  const mark = (on: boolean) => (on ? DRAFT_COLORS.mark : DRAFT_COLORS.empty);
  // Row r of the threading and tie-up is shaft (shafts - 1 - r): the highest shaft on top.
  const at = (rect: Rect) => [rect.x, rect.y] as const;
  pixels.cells(...at(layout.threading), threading.length, shafts, cell, true, (c, r) => mark(threading[c] === shafts - 1 - r));
  pixels.cells(...at(layout.tieup), treadles, shafts, cell, true, (c, r) => mark(tieup[c]?.includes(shafts - 1 - r) ?? false));
  pixels.cells(...at(layout.treadling), treadles, treadling.length, cell, true, (c, r) => mark(treadling[r] === c));
  const colors = drawdownColors(draft, cells ?? drawdown(draft));
  pixels.cells(...at(layout.drawdown), threading.length, treadling.length, cell, true, (c, r) => colors[r][c]);
  return pixels.image();
}

/**
 * The largest cell size (up to `max`, default 64) that keeps an export within
 * MAX_IMAGE_PIXELS and MAX_IMAGE_SIDE, so an export size menu never offers one that fails; 0
 * if none fits. `full` measures the full draft (default gaps), otherwise the drawdown (with
 * or without `grid`).
 */
export function largestCellSize(
  draft: Draft,
  options: { full?: boolean; grid?: boolean; max?: number } = {},
): number {
  const { full = false, grid = false, max = 64 } = options;
  for (let cell = Math.floor(max); cell >= 1; cell--) {
    const { width, height } = full
      ? fullDraftLayout(draft, { cellSize: cell })
      : { width: span(draft.threading.length, cell, grid), height: span(draft.treadling.length, cell, grid) };
    if (fits(width, height)) return cell;
  }
  return 0;
}
