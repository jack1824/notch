import "client-only";

import { recolor, type ImageDataLike } from "@/lib/colorway";
import type { PrintOption } from "@/lib/data/colorway";
import { placeTiles } from "@/lib/repeat/layout";
import type { Hex } from "@/lib/types";
import { pngWithDpi } from "./png-dpi";
import { standInMotifSvg, standInPrintSvg } from "./stand-in";

// Colorway Studio's pixels, in the browser: the print drawn into a canvas (its stored
// picture, a repeat tiled from its motif, or the stand-in for a picture without a file), its
// pixels read for the quantizer (src/lib/colorway extractColors), and a recolor (the engine's
// recolor) painted back into a canvas for the cards, the colorway sheet and the saved file.
// The layout of a repeat comes from the Repeat Maker's engine (placeTiles): two tiles across
// and two down, so a half-drop or a brick shows its shift.
//
// The colors are read from the print at export size, drawn pixel for pixel (nearest
// neighbour, never smoothed): smoothing a print down blends the edges between its colors, and
// the quantizer would count those blends as colors of their own (a flat 3-color print read at
// 480 px has about 47). The engine needs every color at full size (quantize.ts). The cards
// show a smoothed copy at WORKING_SIDE, which recolor maps back onto the same colors.

/** The longest side of the copy the cards show and recolor. */
export const WORKING_SIDE = 480;
/** The longest side of a saved or downloaded colorway. */
export const EXPORT_SIDE = 2400;

export interface DrawnPrint {
  canvas: HTMLCanvasElement;
  /** True when the picture has no file and the stand-in motif was drawn instead. */
  standIn: boolean;
  /**
   * True when every pixel is the print's own, unscaled: a picture drawn at its own size or the
   * stand-in (drawn at the size asked). A repeat's motif is always scaled into its tiles.
   */
  natural: boolean;
}

export interface DrawOptions {
  /**
   * Scale by nearest neighbour, so every pixel drawn is one of the picture's own and no blend
   * of two colors appears. For reading colors; what is shown or saved is drawn smoothed.
   */
  exact?: boolean;
}

/** Smoothing for a draw: high quality, or off for an exact read. */
function smoothing(ctx: CanvasRenderingContext2D, exact: boolean) {
  ctx.imageSmoothingEnabled = !exact;
  if (!exact) ctx.imageSmoothingQuality = "high";
}

export class PrintLoadError extends Error {}

export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new PrintLoadError("This browser cannot draw the print.");
  return ctx;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  try {
    await image.decode();
  } catch {
    throw new PrintLoadError("The print's picture did not load.");
  }
  return image;
}

/** An SVG drawn as an image: from a same-origin blob, so its pixels stay readable. */
async function svgImage(markup: string): Promise<{ image: HTMLImageElement; release: () => void }> {
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  try {
    return {
      image: await loadImage(url),
      release: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

/** A size in the picture's proportions, at most `maxSide` on its longer side (never upscaled past it). */
function fitted(width: number, height: number, maxSide: number): { width: number; height: number } {
  const w = width > 0 ? width : 1;
  const h = height > 0 ? height : 1;
  const scale = maxSide / Math.max(w, h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** A repeat tiled from its motif: two tiles each way in its layout, over its background. */
async function drawRepeat(print: PrintOption, maxSide: number, exact: boolean): Promise<DrawnPrint> {
  const repeat = print.repeat!;
  const aspect = repeat.tileHeightCm > 0 && repeat.tileWidthCm > 0 ? repeat.tileHeightCm / repeat.tileWidthCm : 1;
  let tileWidth = maxSide / 2;
  let tileHeight = tileWidth * aspect;
  if (tileHeight * 2 > maxSide) {
    tileHeight = maxSide / 2;
    tileWidth = tileHeight / aspect;
  }
  const canvas = makeCanvas(tileWidth * 2, tileHeight * 2);
  const ctx = context(canvas);
  smoothing(ctx, exact);
  ctx.fillStyle = repeat.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const standIn = print.src === null;
  const motif = standIn
    ? await svgImage(standInMotifSvg(print.palette, 512))
    : { image: await loadImage(print.src!), release: () => {} };
  try {
    const { image } = motif;
    const mw = image.naturalWidth || 512;
    const mh = image.naturalHeight || 512;
    const fit = Math.min(tileWidth / mw, tileHeight / mh) * (repeat.scale > 0 ? repeat.scale / 100 : 1);
    const dw = mw * fit;
    const dh = mh * fit;
    const grid = placeTiles({
      layout: repeat.layout,
      offsetXPct: repeat.offsetXPct,
      offsetYPct: repeat.offsetYPct,
      tileWidth,
      tileHeight,
      areaWidth: canvas.width,
      areaHeight: canvas.height,
    });
    for (const tile of grid.tiles) {
      ctx.save();
      ctx.translate(tile.x + tileWidth / 2, tile.y + tileHeight / 2);
      ctx.scale(tile.flipX ? -1 : 1, tile.flipY ? -1 : 1);
      if (repeat.rotation) ctx.rotate((repeat.rotation * Math.PI) / 180);
      ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }
  } finally {
    motif.release();
  }
  return { canvas, standIn, natural: false };
}

/**
 * Draws the print at most `maxSide` px on its longer side (a picture is never enlarged): its
 * picture, its repeat, or the stand-in. Throws PrintLoadError when the picture does not load.
 */
export async function drawPrint(print: PrintOption, maxSide: number, { exact = false }: DrawOptions = {}): Promise<DrawnPrint> {
  if (print.repeat) return drawRepeat(print, maxSide, exact);
  if (print.src) {
    const image = await loadImage(print.src);
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const natural = longest > 0 && longest <= maxSide;
    const size = natural
      ? { width: image.naturalWidth, height: image.naturalHeight }
      : fitted(image.naturalWidth, image.naturalHeight, maxSide);
    const canvas = makeCanvas(size.width, size.height);
    const ctx = context(canvas);
    smoothing(ctx, exact);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, standIn: false, natural };
  }
  const size = fitted(print.width, print.height, maxSide);
  const { image, release } = await svgImage(standInPrintSvg(print.palette, size.width, size.height));
  try {
    const canvas = makeCanvas(size.width, size.height);
    context(canvas).drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, standIn: true, natural: true };
  } finally {
    release();
  }
}

/** The print at export size, as a canvas and its pixels: what is saved and exported. */
export interface FullPrint {
  canvas: HTMLCanvasElement;
  pixels: ImageData;
}

export interface ReadPrint {
  /** A smoothed copy at most WORKING_SIDE px: what the cards show and recolor. */
  working: ImageData;
  /** The print at export size, pixel for pixel: what its colors are read from. */
  colors: ImageData;
  standIn: boolean;
  /**
   * The print at export size when the exact read is that already (a picture at its own size,
   * or the stand-in), so saving and exporting need no second draw; else null.
   */
  full: FullPrint | null;
}

/** Reads a print for the studio: its colors from exact pixels, and the cards' working copy. */
export async function readPrint(print: PrintOption): Promise<ReadPrint> {
  const drawn = await drawPrint(print, EXPORT_SIDE, { exact: true });
  const colors = pixelsOf(drawn.canvas);
  const size = fitted(drawn.canvas.width, drawn.canvas.height, Math.min(WORKING_SIDE, Math.max(drawn.canvas.width, drawn.canvas.height)));
  const small = makeCanvas(size.width, size.height);
  const ctx = context(small);
  smoothing(ctx, false);
  ctx.drawImage(drawn.canvas, 0, 0, small.width, small.height);
  return {
    working: pixelsOf(small),
    colors,
    standIn: drawn.standIn,
    full: drawn.natural ? { canvas: drawn.canvas, pixels: colors } : null,
  };
}

/** The canvas's pixels, for the quantizer and recolor. */
export function pixelsOf(canvas: HTMLCanvasElement): ImageData {
  try {
    return context(canvas).getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    throw new PrintLoadError("This picture's colors cannot be read here.");
  }
}

/**
 * The pixels recolored by a mapping (one target per source color), as a canvas. With
 * `keepTexture` (the engine's mode for scanned and photographed prints) every pixel moves by
 * its color's change, so the grain and soft edges stay; without it (flat prints) every pixel
 * takes its color's target exactly, so colors merged by the count stay clean.
 */
export function recolorCanvas(
  image: ImageDataLike,
  sources: readonly { hex: Hex }[],
  targets: readonly { hex: Hex }[],
  keepTexture = false,
): HTMLCanvasElement {
  const out = recolor(image, sources, targets, { keepTexture });
  const canvas = makeCanvas(out.width, out.height);
  context(canvas).putImageData(new ImageData(new Uint8ClampedArray(out.data), out.width, out.height), 0, 0);
  return canvas;
}

/** Draws `source` to fill a box (cover), centered, cropping what overflows. */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource & { width: number; height: number },
  x: number,
  y: number,
  width: number,
  height: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(width / source.width, height / source.height);
  const sw = width / scale;
  const sh = height / scale;
  const sx = (source.width - sw) / 2;
  const sy = (source.height - sh) / 2;
  ctx.drawImage(source, sx, sy, sw, sh, x, y, width, height);
  return { sx, sy, sw, sh };
}

/**
 * A canvas as a PNG file. With `dpi` the file says its resolution (a pHYs chunk), so print
 * software opens it at its real size; the browser's own PNG says none, which reads as 72 DPI.
 */
export async function pngOf(canvas: HTMLCanvasElement, dpi?: number): Promise<Blob> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((made) => (made ? resolve(made) : reject(new PrintLoadError("The file could not be made."))), "image/png");
  });
  if (!dpi) return blob;
  const bytes = pngWithDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/png" });
}

/** Starts a download of a file made in the browser. */
export function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "Ajrakh board, Laterite" → "ajrakh-board-laterite". */
export function fileSlug(...parts: string[]): string {
  return (
    parts
      .join(" ")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "colorway"
  );
}
