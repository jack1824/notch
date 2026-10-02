import type { RepeatGeometry, RepeatLayout } from "./types";

// Repeat layouts (docs/BRANCH_AI_PLAN.md §4.1): where each tile goes to cover an area, for
// the live preview and the real-size export. Ported from the mockup's tile loop
// (docs/mockups/RepeatMaker.dc.html:119-129, the same rules as the landing page demo in
// docs/mockups/landing.html:681-690):
//
// - straight: a plain grid.
// - half_drop: every other column drops by half a tile (the mockup: odd |c| → y += px / 2).
// - brick: every other row steps across by half a tile (odd |r| → x += px / 2).
// - mirror: every other column flips left to right, every other row top to bottom.
// - custom (the plan's "custom drop/step offset (%)"): column c drops by c x drop% of the
//   tile height, or row r steps by r x step% of the tile width, wrapped to one tile. Half-drop
//   is a 50% drop and brick a 50% step. A rectangle tiles the plane with a drop or a step but
//   not both at once (the shifted rows and columns would overlap), so a custom repeat uses
//   one of them: validateRepeatSpec (size.ts) says so, and this module uses the drop.
//
// Units are the caller's (px for the preview, cm for real-size math): every function here
// works in whatever unit the tile and area sizes are given in.

export interface LayoutOption {
  id: RepeatLayout;
  /** The button label (RepeatMaker.dc.html:133; "Custom" from docs/SCREENS.md §15). */
  label: string;
}

/** The layout picker, in the mockup's order, with the plan's custom layout last. */
export const REPEAT_LAYOUTS: readonly LayoutOption[] = [
  { id: "straight", label: "Straight" },
  { id: "half_drop", label: "Half-drop" },
  { id: "brick", label: "Brick" },
  { id: "mirror", label: "Mirror" },
  { id: "custom", label: "Custom" },
];

export function layoutLabel(layout: RepeatLayout): string {
  return REPEAT_LAYOUTS.find((option) => option.id === layout)?.label ?? layout;
}

/**
 * The shift between neighbouring tiles as fractions of a tile, 0 ≤ value < 1: `drop` moves
 * each column down by drop x tile height, `step` moves each row across by step x tile width.
 * At most one of them is non-zero (see the header). Out-of-range custom values wrap (a 150%
 * drop is a 50% drop); values that are not finite count as 0.
 */
export function layoutShift({ layout, offsetXPct = 0, offsetYPct = 0 }: RepeatGeometry): {
  drop: number;
  step: number;
} {
  if (layout === "half_drop") return { drop: 0.5, step: 0 };
  if (layout === "brick") return { drop: 0, step: 0.5 };
  if (layout !== "custom") return { drop: 0, step: 0 };
  const drop = wrapFraction(offsetYPct / 100);
  return drop !== 0 ? { drop, step: 0 } : { drop: 0, step: wrapFraction(offsetXPct / 100) };
}

/** The fractional part, 0 ≤ result < 1, with float noise next to a whole number snapped to 0. */
export function wrapFraction(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const fraction = value - Math.floor(value);
  return fraction < 1e-9 || 1 - fraction < 1e-9 ? 0 : fraction;
}

/** True when the tile in column `col`, row `row` is drawn flipped (mirror layout only). */
export function tileFlips(layout: RepeatLayout, col: number, row: number): { flipX: boolean; flipY: boolean } {
  if (layout !== "mirror") return { flipX: false, flipY: false };
  return { flipX: mod(col, 2) === 1, flipY: mod(row, 2) === 1 };
}

/** A rectangle: top-left corner and size. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlacedTile {
  /** Grid position. Row 0, column 0 is the tile whose top-left sits at the origin. */
  row: number;
  col: number;
  /** Top-left corner in area coordinates (may be negative for tiles cut by the top or left). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Mirror layout: draw this tile flipped left to right and/or top to bottom. */
  flipX: boolean;
  flipY: boolean;
  /** The part of the tile inside the area, in the tile's own coordinates (0,0 = its top-left, before any flip). */
  visible: Rect;
  /** True when the area cuts part of this tile off. */
  partial: boolean;
}

export interface TileGridInput extends RepeatGeometry {
  tileWidth: number;
  tileHeight: number;
  /** The area to cover, from (0, 0). */
  areaWidth: number;
  areaHeight: number;
  /** Where tile (0, 0)'s top-left corner sits. The mockup draws its grid from (24, 24). Default 0, 0. */
  originX?: number;
  originY?: number;
  /** A guard for runaway inputs (a 1 mm tile over 100 m). Default 100,000 tiles. */
  maxTiles?: number;
}

export interface TileGrid {
  /** Every tile that overlaps the area, sorted by row then column. */
  tiles: PlacedTile[];
  /** Distinct columns and rows used. */
  columns: number;
  rows: number;
  /** Tiles entirely inside the area, and tiles the area's edges cut. */
  fullTiles: number;
  partialTiles: number;
}

export const DEFAULT_MAX_TILES = 100_000;

const EMPTY_GRID: TileGrid = { tiles: [], columns: 0, rows: 0, fullTiles: 0, partialTiles: 0 };
const EPSILON = 1e-9;

/**
 * Every tile needed to cover the area, with its position, flips and the part that shows.
 * Returns no tiles when a size is not a positive number (the settings pane reports why, via
 * validateRepeatSpec). Throws a RangeError when covering the area would take more than
 * `maxTiles` tiles.
 */
export function placeTiles(input: TileGridInput): TileGrid {
  const { tileWidth: w, tileHeight: h, areaWidth, areaHeight, layout } = input;
  const originX = finiteOr(input.originX, 0);
  const originY = finiteOr(input.originY, 0);
  if (![w, h, areaWidth, areaHeight].every((value) => Number.isFinite(value) && value > 0)) return EMPTY_GRID;

  const maxTiles = input.maxTiles ?? DEFAULT_MAX_TILES;
  const estimate = (Math.ceil(areaWidth / w) + 2) * (Math.ceil(areaHeight / h) + 2);
  if (estimate > maxTiles) {
    throw new RangeError(`Covering ${areaWidth} x ${areaHeight} with ${w} x ${h} tiles needs about ${estimate} tiles (limit ${maxTiles}).`);
  }

  const { drop, step } = layoutShift(input);
  const tiles: PlacedTile[] = [];
  const add = (row: number, col: number, x: number, y: number) => {
    const left = Math.max(x, 0);
    const top = Math.max(y, 0);
    const right = Math.min(x + w, areaWidth);
    const bottom = Math.min(y + h, areaHeight);
    if (right - left <= EPSILON || bottom - top <= EPSILON) return;
    const visible = { x: left - x, y: top - y, width: right - left, height: bottom - top };
    tiles.push({
      row,
      col,
      x,
      y,
      width: w,
      height: h,
      ...tileFlips(layout, col, row),
      visible,
      partial: visible.width < w - EPSILON || visible.height < h - EPSILON,
    });
  };

  if (step !== 0) {
    // Rows first: each row is a run of tiles shifted across by its step.
    for (const row of indexRange(originY, h, areaHeight)) {
      const shift = wrapFraction(row * step) * w;
      for (const col of indexRange(originX + shift, w, areaWidth)) {
        add(row, col, originX + shift + col * w, originY + row * h);
      }
    }
  } else {
    // Columns first: each column is a run of tiles dropped by its drop (0 for straight and mirror).
    for (const col of indexRange(originX, w, areaWidth)) {
      const shift = wrapFraction(col * drop) * h;
      for (const row of indexRange(originY + shift, h, areaHeight)) {
        add(row, col, originX + col * w, originY + shift + row * h);
      }
    }
  }

  tiles.sort((a, b) => a.row - b.row || a.col - b.col);
  const partialTiles = tiles.filter((tile) => tile.partial).length;
  return {
    tiles,
    columns: new Set(tiles.map((tile) => tile.col)).size,
    rows: new Set(tiles.map((tile) => tile.row)).size,
    fullTiles: tiles.length - partialTiles,
    partialTiles,
  };
}

/** The indexes i where [start + i·size, start + (i+1)·size) overlaps [0, length). */
function indexRange(start: number, size: number, length: number): number[] {
  const first = Math.floor((0 - start) / size);
  const last = Math.ceil((length - start) / size) - 1;
  const indexes: number[] = [];
  for (let i = first; i <= last; i++) indexes.push(i);
  return indexes;
}

export interface MotifCopiesInput extends RepeatGeometry {
  tileWidth: number;
  tileHeight: number;
  /** The motif's bounding box inside the tile (after scale, rotation and spacing), in the tile's coordinates. */
  box: Rect;
}

/**
 * Where to draw a motif inside one tile so the tile repeats seamlessly in its layout: the
 * motif's own place (0, 0) plus every copy shifted one repeat across, down or both (with the
 * layout's drop or step) that overlaps the tile. Draw the motif translated by each offset and
 * clip to the tile: the part that crosses an edge comes back in on the opposite edge, so the
 * export passes the edge check by construction (edges.test.ts renders this). Mirror tiles are
 * not wrapped: each neighbour is the tile flipped, so a motif crossing the edge meets its own
 * reflection; only (0, 0) is returned. Empty when the sizes are not positive.
 */
export function motifCopies(input: MotifCopiesInput): { dx: number; dy: number }[] {
  const { tileWidth: w, tileHeight: h, box } = input;
  if (![w, h, box.width, box.height].every((value) => Number.isFinite(value) && value > 0)) return [];
  if (![box.x, box.y].every(Number.isFinite)) return [];
  if (input.layout === "mirror") return [{ dx: 0, dy: 0 }];

  const { drop, step } = layoutShift(input);
  const overlaps = (dx: number, dy: number) =>
    box.x + dx < w - EPSILON && box.x + dx + box.width > EPSILON && box.y + dy < h - EPSILON && box.y + dy + box.height > EPSILON;
  // The copies of the motif are at i·a + j·b on the repeat's lattice: a = (w, drop·h), b = (step·w, h).
  const copies: { dx: number; dy: number }[] = [];
  // Overlap needs |i| within the box's reach across, and |j| within its reach down; the drop
  // (or step) moves one by less than a tile per step of the other, so one range covers both.
  const reach = (size: number, length: number) => Math.ceil(size / length) + 2;
  const r = reach(box.width + Math.abs(box.x), w) + reach(box.height + Math.abs(box.y), h);
  for (let i = -r; i <= r; i++) {
    for (let j = -r; j <= r; j++) {
      const dx = i * w + j * step * w;
      const dy = i * drop * h + j * h;
      if (overlaps(dx, dy)) copies.push({ dx, dy });
    }
  }
  return copies.sort((a, b) => Math.abs(a.dx) + Math.abs(a.dy) - (Math.abs(b.dx) + Math.abs(b.dy)) || a.dy - b.dy || a.dx - b.dx);
}

/**
 * The smallest block of tiles that repeats straight (a plain grid, no drop, step or flip):
 * what a printer that only does straight repeats needs in the file. Straight is 1 x 1, mirror
 * 2 x 2 (the flips), half-drop 2 columns, brick 2 rows. A custom drop of p/q of a tile needs
 * q columns, so the integer pixel offsets decide it: pass the tile and offset in pixels (from
 * exportPixels in size.ts) for an exact answer. Returns null when no block of at most
 * `maxTiles` tiles exists (send the tile with its drop or step setting instead).
 */
export function straightBlock(
  layout: RepeatLayout,
  pixels?: { widthPx: number; heightPx: number; dropPx: number; stepPx: number },
  maxTiles = 16,
): { columns: number; rows: number } | null {
  let block: { columns: number; rows: number };
  if (layout === "straight") block = { columns: 1, rows: 1 };
  else if (layout === "mirror") block = { columns: 2, rows: 2 };
  else if (layout === "half_drop") block = { columns: 2, rows: 1 };
  else if (layout === "brick") block = { columns: 1, rows: 2 };
  else {
    if (!pixels) return null;
    const { widthPx, heightPx, dropPx, stepPx } = pixels;
    if (dropPx !== 0) block = { columns: heightPx / gcd(heightPx, mod(dropPx, heightPx)), rows: 1 };
    else if (stepPx !== 0) block = { columns: 1, rows: widthPx / gcd(widthPx, mod(stepPx, widthPx)) };
    else block = { columns: 1, rows: 1 };
  }
  return block.columns * block.rows <= maxTiles ? block : null;
}

/** Greatest common divisor of two non-negative integers. */
export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) [x, y] = [y, x % y];
  return x;
}

/** Modulo that is never negative: mod(-1, 2) = 1. */
export function mod(value: number, by: number): number {
  return ((value % by) + by) % by;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}
