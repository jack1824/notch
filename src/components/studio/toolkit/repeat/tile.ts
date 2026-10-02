import {
  exportPixels,
  layoutShift,
  motifCopies,
  placeTiles,
  type Rect,
  type RepeatGeometry,
  type RepeatSettings,
  type TileGrid,
} from "@/lib/repeat";

// One repeat tile, drawn from a motif and the student's settings (docs/BRANCH_AI_PLAN.md §4.1:
// scale, rotation, spacing, background). Shared by the live preview, the print check's tile
// and the real-size export (the worker), so all three draw the same tile. The engine decides
// where the copies go (motifCopies: a motif crossing an edge comes back in on the opposite
// edge, so the tile repeats seamlessly in its layout) and where the tiles go (placeTiles);
// this file only turns the settings into the motif's box and paints.
//
// The settings' units are the engine's (src/lib/repeat/types.ts): spacing is the space kept
// clear around the motif, in percent of the tile; scale is a percent of the motif's fitted
// size, the size at which the whole motif fits inside that space; rotation is clockwise,
// around the motif's centre. The motif sits in the middle of the tile.

export interface MotifSize {
  width: number;
  height: number;
}

export interface MotifPlacement {
  /** The motif's drawn size before rotation, in tile pixels. */
  width: number;
  height: number;
  /** Its centre, in tile pixels. */
  cx: number;
  cy: number;
  /** Degrees, clockwise. */
  rotation: number;
  /** The rotated motif's bounding box, in tile pixels: what motifCopies wraps. */
  box: Rect;
}

export type TileSettings = Pick<RepeatSettings, "scale" | "rotation" | "spacing">;

/** Where the motif goes in a tile of `tileWidth` x `tileHeight` pixels; null when a size is not positive. */
export function motifPlacement(
  settings: TileSettings,
  motif: MotifSize,
  tileWidth: number,
  tileHeight: number,
): MotifPlacement | null {
  const sizes = [motif.width, motif.height, tileWidth, tileHeight];
  if (!sizes.every((value) => Number.isFinite(value) && value > 0)) return null;
  const room = Math.max(0, 1 - clamp(settings.spacing, 0, 100) / 100);
  const fit = Math.min((tileWidth * room) / motif.width, (tileHeight * room) / motif.height);
  const scale = Math.max(0, settings.scale) / 100;
  const width = motif.width * fit * scale;
  const height = motif.height * fit * scale;
  if (!(width > 0) || !(height > 0)) return null;
  const radians = (settings.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const boxWidth = width * cos + height * sin;
  const boxHeight = width * sin + height * cos;
  const cx = tileWidth / 2;
  const cy = tileHeight / 2;
  return {
    width,
    height,
    cx,
    cy,
    rotation: settings.rotation,
    box: { x: cx - boxWidth / 2, y: cy - boxHeight / 2, width: boxWidth, height: boxHeight },
  };
}

/** The motif's printed size in cm, for the resolution check: its drawn size on a tile of that many cm. */
export function motifPrintCm(
  placement: MotifPlacement,
  tilePx: { width: number; height: number },
  tileCm: { width: number; height: number },
): { width: number; height: number } {
  return {
    width: (placement.width / tilePx.width) * tileCm.width,
    height: (placement.height / tilePx.height) * tileCm.height,
  };
}

/** True when part of the motif crosses the tile's edges (it then wraps to the opposite side). */
export function motifCrossesEdge(placement: MotifPlacement, tileWidth: number, tileHeight: number): boolean {
  const { box } = placement;
  const epsilon = 1e-6;
  return (
    box.x < -epsilon || box.y < -epsilon || box.x + box.width > tileWidth + epsilon || box.y + box.height > tileHeight + epsilon
  );
}

export interface TileDrawSpec extends RepeatGeometry, TileSettings {
  background: string;
}

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Paints one tile at (0, 0): the background, then the motif at every copy the layout needs,
 * clipped to the tile. `motifSize` is the motif's own size in pixels (its natural size).
 */
export function drawTile(
  context: Context2D,
  motif: CanvasImageSource,
  motifSize: MotifSize,
  spec: TileDrawSpec,
  width: number,
  height: number,
): void {
  context.save();
  context.beginPath();
  context.rect(0, 0, width, height);
  context.clip();
  context.fillStyle = spec.background;
  context.fillRect(0, 0, width, height);
  const placement = motifPlacement(spec, motifSize, width, height);
  if (placement) {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    const copies = motifCopies({ ...spec, tileWidth: width, tileHeight: height, box: placement.box });
    for (const { dx, dy } of copies) {
      context.save();
      context.translate(placement.cx + dx, placement.cy + dy);
      if (placement.rotation) context.rotate((placement.rotation * Math.PI) / 180);
      context.drawImage(motif, -placement.width / 2, -placement.height / 2, placement.width, placement.height);
      context.restore();
    }
  }
  context.restore();
}

/**
 * Paints a tiled area from a finished tile: the tiles placeTiles puts over an area of
 * `areaWidth` x `areaHeight`, with tile (0, 0) at (originX, originY), mirror flips included.
 * The export draws its bands with this (origin moved up by the band's top), the preview its
 * view. Returns the tiles placed, for the preview's tile lines.
 */
export function drawTiles(
  context: Context2D,
  tile: CanvasImageSource,
  geometry: RepeatGeometry,
  area: { tileWidth: number; tileHeight: number; areaWidth: number; areaHeight: number; originX?: number; originY?: number },
): TileGrid {
  const grid = placeTiles({ ...geometry, ...area });
  for (const placed of grid.tiles) {
    if (placed.flipX || placed.flipY) {
      context.save();
      context.translate(placed.x + (placed.flipX ? placed.width : 0), placed.y + (placed.flipY ? placed.height : 0));
      context.scale(placed.flipX ? -1 : 1, placed.flipY ? -1 : 1);
      context.drawImage(tile, 0, 0, placed.width, placed.height);
      context.restore();
    } else {
      context.drawImage(tile, placed.x, placed.y, placed.width, placed.height);
    }
  }
  return grid;
}

/** The tile's pixel size for the print check: the export's shape, at most `maxSide` on its longest side. */
export function checkTileSize(
  spec: RepeatGeometry & { tileWidthCm: number; tileHeightCm: number; dpi: number },
  maxSide = 1024,
): { width: number; height: number } | null {
  if (!(spec.tileWidthCm > 0) || !(spec.tileHeightCm > 0) || !(spec.dpi > 0)) return null;
  const full = exportPixels({ ...spec, tileWidthCm: spec.tileWidthCm, tileHeightCm: spec.tileHeightCm, dpi: spec.dpi });
  const scale = Math.min(1, maxSide / Math.max(full.widthPx, full.heightPx));
  const { drop, step } = layoutShift(spec);
  // A half-drop or brick tile keeps an even side, so its 50% shift lands on a whole pixel.
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  const width = step === 0.5 ? even(full.widthPx * scale) : Math.max(1, Math.round(full.widthPx * scale));
  const height = drop === 0.5 ? even(full.heightPx * scale) : Math.max(1, Math.round(full.heightPx * scale));
  return { width, height };
}

/**
 * The geometry with a custom drop or step snapped to whole pixels of a tile this size, so
 * the copies inside the tile, the tiles placed beside it and the edge check (which rounds
 * the shift to a pixel) all use the same shift. Half-drop and brick tiles have an even side
 * (exportPixels, checkTileSize), so their 50% already lands on a pixel.
 */
export function pixelGeometry(geometry: RepeatGeometry, widthPx: number, heightPx: number): RepeatGeometry {
  if (geometry.layout !== "custom") return geometry;
  const { drop, step } = layoutShift(geometry);
  return {
    layout: "custom",
    offsetYPct: drop > 0 ? ((Math.round(drop * heightPx) % heightPx) / heightPx) * 100 : 0,
    offsetXPct: step > 0 ? ((Math.round(step * widthPx) % widthPx) / widthPx) * 100 : 0,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
