import { assertImage, deltaE76, pixelAlpha, pixelRgb, rgbToLab, type Rgb } from "./pixels";
import type { ImageDataLike } from "./types";

// Reads a tile file for the "Tile cropped to repeat" check (docs/BRANCH_AI_PLAN.md §6.1:
// "Exported tile contains exactly one repeat, no margins"). Repeat Maker's own "tile only"
// export is right by construction; this is for files made elsewhere and uploaded to Print
// Studio. Two mistakes are visible in the pixels:
//
// - a transparent border: rows or columns with nothing in them, which print as blank fabric
//   between repeats. (A border of the background color cannot be told apart from the design's
//   own background, so it is not reported.)
// - several repeats in one file: a 2 x 2 or 3 x 3 preview saved instead of the tile. The file
//   then equals itself shifted by width / n (or height / n). Copies count as equal when the
//   sampled pixels differ by under deltaE 2 on average (below one just-noticeable
//   difference, allowing JPEG noise) and fewer than 0.5% of samples differ by more than 10.
//   That alone is not proof: a stripe that never changes along an axis, or a tile with one
//   small motif on a plain ground, also matches itself at most shifts. So the same comparison
//   runs at three control shifts that are not a whole number of copies, and copies count only
//   when the image clearly differs there (at least 10 samples over deltaE 10) and the copy
//   shift has at most a fifth as many such samples. A stripe, a plain file or a sparse tile
//   with no structure along an axis reads as one repeat along it.

/** A pixel at or under this alpha counts as empty (antialiasing leaves near-zero alphas). */
const EMPTY_ALPHA = 3;
/** Tried copy counts per axis, largest first. */
const MAX_COPIES = 6;
/** Pixels sampled per comparison, at most. */
const SAMPLES = 4096;

export interface TileFileAnalysis {
  widthPx: number;
  heightPx: number;
  /** Fully transparent rows or columns at each side, in px (0 when the edge has pixels). */
  transparentEdgePx: { top: number; right: number; bottom: number; left: number };
  /** How many copies of the design the file holds across and down (1 = a single repeat). */
  repeatsAcross: number;
  repeatsDown: number;
}

/** Reads a tile file. Throws a RangeError for an image with no pixels (see assertImage). */
export function analyzeTileFile(image: ImageDataLike): TileFileAnalysis {
  assertImage(image);
  return {
    widthPx: image.width,
    heightPx: image.height,
    transparentEdgePx: transparentEdges(image),
    repeatsAcross: copies(image, "x"),
    repeatsDown: copies(image, "y"),
  };
}

function transparentEdges(image: ImageDataLike): TileFileAnalysis["transparentEdgePx"] {
  const { width, height } = image;
  const emptyRow = (y: number) => {
    for (let x = 0; x < width; x++) if (pixelAlpha(image, x, y) > EMPTY_ALPHA) return false;
    return true;
  };
  const emptyCol = (x: number) => {
    for (let y = 0; y < height; y++) if (pixelAlpha(image, x, y) > EMPTY_ALPHA) return false;
    return true;
  };
  let top = 0;
  while (top < height && emptyRow(top)) top++;
  if (top === height) return { top: height, right: width, bottom: height, left: width };
  let bottom = 0;
  while (emptyRow(height - 1 - bottom)) bottom++;
  let left = 0;
  while (emptyCol(left)) left++;
  let right = 0;
  while (emptyCol(width - 1 - right)) right++;
  return { top, right, bottom, left };
}

/**
 * Control shifts, as fractions of the side: none is a whole number of copies for any n up to
 * MAX_COPIES, and no single finer period lines up with all three.
 */
const CONTROL_SHIFTS = [0.137, 0.271, 0.413];
/** A pixel pair this far apart (deltaE) counts as different. */
const FAR_DELTA_E = 10;
/** The control shifts must find at least this many different samples to show structure along the axis. */
const MIN_EVIDENCE = 10;

/** The largest n (up to MAX_COPIES) for which the image is n copies of one repeat along the axis. */
function copies(image: ImageDataLike, axis: "x" | "y"): number {
  const size = axis === "x" ? image.width : image.height;
  const white: Rgb = [255, 255, 255];
  if (size < 4 || isFlat(image, white)) return 1;
  // How different the image is from itself at shifts that are not a copy: its structure along the axis.
  const control = CONTROL_SHIFTS.map((fraction) => compare(image, axis, Math.max(1, Math.round(size * fraction)), white)).reduce(
    (most, next) => (next.farShare > most.farShare ? next : most),
  );
  if (control.far < MIN_EVIDENCE) return 1;
  for (let n = MAX_COPIES; n >= 2; n--) {
    if (size % n !== 0 || size / n < 2) continue;
    const shifted = compare(image, axis, size / n, white);
    if (shifted.mean < 2 && shifted.farShare < 0.005 && shifted.farShare * 5 <= control.farShare) return n;
  }
  return 1;
}

/** Compares sampled pixels with the pixel `shift` further along the axis: mean deltaE, and how many differ by over FAR_DELTA_E. */
function compare(
  image: ImageDataLike,
  axis: "x" | "y",
  shift: number,
  background: Rgb,
): { mean: number; far: number; farShare: number } {
  const { width, height } = image;
  const spanX = axis === "x" ? width - shift : width;
  const spanY = axis === "y" ? height - shift : height;
  const points = samplePoints(spanX, spanY);
  let total = 0;
  let far = 0;
  for (const [x, y] of points) {
    const a = rgbToLab(pixelRgb(image, x, y, background));
    const b = rgbToLab(pixelRgb(image, axis === "x" ? x + shift : x, axis === "y" ? y + shift : y, background));
    const d = deltaE76(a, b);
    total += d;
    if (d > FAR_DELTA_E) far++;
  }
  return { mean: total / points.length, far, farShare: far / points.length };
}

/** True when every sampled pixel is within deltaE 2 of the first. */
function isFlat(image: ImageDataLike, background: Rgb): boolean {
  const first = rgbToLab(pixelRgb(image, 0, 0, background));
  return samplePoints(image.width, image.height).every(
    ([x, y]) => deltaE76(first, rgbToLab(pixelRgb(image, x, y, background))) < 2,
  );
}

/** Up to SAMPLES points on an even grid over [0, width) x [0, height), every pixel when small enough. */
function samplePoints(width: number, height: number): [number, number][] {
  const stepX = Math.max(1, Math.ceil(width / Math.sqrt((SAMPLES * width) / height)));
  const stepY = Math.max(1, Math.ceil(height / Math.sqrt((SAMPLES * height) / width)));
  const points: [number, number][] = [];
  // Start a third of a step in, so the grid does not sit on the tile's first row and column.
  for (let y = Math.floor(stepY / 3); y < height; y += stepY) {
    for (let x = Math.floor(stepX / 3); x < width; x += stepX) points.push([x, y]);
  }
  return points;
}
