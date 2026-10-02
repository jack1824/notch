import type { RepeatGeometry } from "@/lib/repeat";
import { drawTile, drawTiles, type MotifSize, type TileDrawSpec } from "../repeat/tile";
import { createPngWriter } from "./encode/png";
import type { RasterFormat, RasterWriter } from "./encode/raster";
import { createTiffWriter } from "./encode/tiff";

// Makes a real-size print file from a repeat (docs/BRANCH_AI_PLAN.md §4.1 and §6): one tile
// drawn at the export's pixel size, then the file's area covered with it, a band of rows at
// a time, each band handed to the PNG or TIFF writer (./encode). Shared by the worker
// (./raster.worker.ts, with OffscreenCanvas) and the main-thread fallback for browsers whose
// workers cannot draw, so both make the same file.
//
// The tile comes either from a motif and the Repeat Maker's settings (drawTile) or from a
// finished tile file (Print Studio's fabric sample), scaled to the export's pixels.

export type TileSource =
  | { kind: "motif"; motif: CanvasImageSource; motifSize: MotifSize; spec: TileDrawSpec }
  | { kind: "file"; image: CanvasImageSource };

export interface RasterJob {
  tile: TileSource;
  /** The tile's size in the file, px (exportPixels). */
  tileWidthPx: number;
  tileHeightPx: number;
  /** The layout, its custom shift snapped to these pixels (pixelGeometry). */
  geometry: RepeatGeometry;
  /** The file's size, px: the tile, its straight-repeat block, or a length of fabric. */
  areaWidthPx: number;
  areaHeightPx: number;
  format: RasterFormat;
  dpi: number;
  /** PNG only: keep transparency (a tile file with see-through parts). */
  alpha: boolean;
}

/** What the worker is sent: the job with its image as an ImageBitmap, which moves between threads. */
export type RasterJobMessage = Omit<RasterJob, "tile"> & {
  tile: { kind: "motif"; motif: ImageBitmap; motifSize: MotifSize; spec: TileDrawSpec } | { kind: "file"; image: ImageBitmap };
};

export type RasterReply = { type: "progress"; done: number } | { type: "done"; blob: Blob } | { type: "error"; message: string };

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type AnyContext = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

/** The most pixels drawn in one band (about 16 MB of RGBA). */
const BAND_PIXELS = 4_000_000;

export function bandRowsFor(width: number): number {
  return Math.max(8, Math.floor(BAND_PIXELS / Math.max(1, width)));
}

function writerFor(job: RasterJob): RasterWriter {
  return job.format === "tiff"
    ? createTiffWriter(job.areaWidthPx, job.areaHeightPx, { dpi: job.dpi })
    : createPngWriter(job.areaWidthPx, job.areaHeightPx, { dpi: job.dpi, alpha: job.alpha });
}

function context2d(canvas: AnyCanvas): AnyContext {
  const context = canvas.getContext("2d", { willReadFrequently: true }) as AnyContext | null;
  if (!context) throw new Error("This browser cannot draw the file.");
  return context;
}

/**
 * Draws the file and returns it. `makeCanvas` gives an OffscreenCanvas in a worker and a
 * canvas element on the main thread; `onProgress` hears 0 to 1 after each band;
 * `shouldStop` is asked between bands.
 */
export async function renderRaster(
  job: RasterJob,
  makeCanvas: (width: number, height: number) => AnyCanvas,
  onProgress: (done: number) => void = () => {},
  shouldStop: () => boolean = () => false,
): Promise<Blob> {
  const { tileWidthPx: tileWidth, tileHeightPx: tileHeight, areaWidthPx: width, areaHeightPx: height } = job;
  const tile = makeCanvas(tileWidth, tileHeight);
  const tileContext = context2d(tile);
  if (job.tile.kind === "motif") {
    drawTile(tileContext, job.tile.motif, job.tile.motifSize, { ...job.tile.spec, ...job.geometry }, tileWidth, tileHeight);
  } else {
    tileContext.imageSmoothingEnabled = true;
    tileContext.imageSmoothingQuality = "high";
    tileContext.drawImage(job.tile.image, 0, 0, tileWidth, tileHeight);
  }

  const writer = writerFor(job);
  const rows = Math.min(height, bandRowsFor(width));
  const band = makeCanvas(width, rows);
  const context = context2d(band);
  for (let top = 0; top < height; top += rows) {
    if (shouldStop()) throw new DOMException("The export was stopped.", "AbortError");
    const bandRows = Math.min(rows, height - top);
    context.clearRect(0, 0, width, rows);
    drawTiles(context, tile, job.geometry, {
      tileWidth,
      tileHeight,
      areaWidth: width,
      areaHeight: bandRows,
      originX: 0,
      originY: -top,
    });
    const pixels = context.getImageData(0, 0, width, bandRows);
    await writer.write(pixels.data, bandRows);
    onProgress(Math.min(1, (top + bandRows) / height));
  }
  return writer.finish();
}
