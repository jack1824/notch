import { assertImage, deltaE76, rgbHex, rgbToLab, type Lab, type Rgb } from "../repeat/pixels";
import type { ImageDataLike } from "../repeat/types";
import type { Hex } from "../types";

// Counts the inks a print needs, for the screen-print colors check (docs/BRANCH_AI_PLAN.md
// §6.1: "Distinct colors after quantization greater than the chosen screen count"). Colorway
// Studio quantizes to a number the student picks (§4.2); this counts what is really in the
// file, so the check works on any upload.
//
// How: a histogram of the opaque pixels (5 bits per channel), then the bins, most common
// first, join the nearest color within deltaE 6 or start a new one (CIE76, the plan's own
// "visible difference" from the edge rule). Grain and JPEG noise sit well inside 6; two
// colors a student picked on purpose sit outside it (raw khadi #E6DCC8 and ivory #F4EFE3
// are 8 apart, two screens). It is an estimate for a warning, not a color separation.
//
// Antialiased edges are not inks. The edge between two inks is a ramp of blends, and on small
// dots or fine lines those blends add up to several percent of the pixels, enough to read as
// extra inks (a two-ink dot print counted 3 to 5 at print size and 8 at preview size). So
// the histogram leaves out a pixel that lies on the line between its two neighbours (left
// and right, above and below, or diagonal) when those neighbours clearly differ (at least 48
// levels apart in RGB): it is a mix of them. A pixel inside an ink area, on a flat ground or in a
// thin line of one ink (both neighbours the ground) is kept. Colors under 0.5% of what is
// left are dropped as specks. Pass the tile at its print size: smaller previews are mostly
// edges.

export interface PrintColorOptions {
  /** Colors closer than this (CIE76) count as one ink. Default 6. */
  mergeDeltaE?: number;
  /** Colors covering less than this share of the counted pixels (opaque, not blends) are left out. Default 0.005. */
  minShare?: number;
  /** Stop after this many colors (photographs). Default 64. */
  maxColors?: number;
}

export interface PrintColors {
  /** Distinct inks counted. */
  count: number;
  /** True when counting stopped at maxColors: the print has at least `count` colors. */
  capped: boolean;
  /** The inks, most used first, with their share of the counted pixels. */
  colors: { hex: Hex; share: number }[];
}

/** Pixels with alpha under this are unprinted fabric, not an ink. */
const OPAQUE_ALPHA = 128;
/** Two neighbours at least this far apart (RGB distance, 0–255 per channel) are two different colors. */
const BLEND_NEIGHBOUR_DISTANCE = 48;
/** A pixel this close to the line between them (a share of their distance, at least 6 levels) is a mix of them. */
const BLEND_OFF_LINE = 0.15;

export function countPrintColors(image: ImageDataLike, options: PrintColorOptions = {}): PrintColors {
  assertImage(image);
  const { mergeDeltaE = 6, minShare = 0.005, maxColors = 64 } = options;

  // Without the blends; a file made only of blends (it cannot quite be) falls back to every pixel.
  let histogram = buildHistogram(image, true);
  if (histogram.pixels === 0) histogram = buildHistogram(image, false);
  const { counts, sums, pixels: opaque } = histogram;
  if (opaque === 0) return { count: 0, capped: false, colors: [] };

  const bins = Array.from(counts.keys())
    .filter((bin) => counts[bin] > 0)
    .sort((a, b) => counts[b] - counts[a]);

  interface Cluster {
    lab: Lab;
    rgb: Rgb;
    pixels: number;
  }
  const clusters: Cluster[] = [];
  let capped = false;
  for (const bin of bins) {
    const n = counts[bin];
    const rgb: Rgb = [sums[bin * 3] / n, sums[bin * 3 + 1] / n, sums[bin * 3 + 2] / n];
    const lab = rgbToLab(rgb);
    let nearest: Cluster | null = null;
    let nearestDistance = Infinity;
    for (const cluster of clusters) {
      const distance = deltaE76(lab, cluster.lab);
      if (distance < nearestDistance) {
        nearest = cluster;
        nearestDistance = distance;
      }
    }
    if (nearest && (nearestDistance < mergeDeltaE || clusters.length >= maxColors)) {
      if (nearestDistance >= mergeDeltaE) capped = true;
      nearest.pixels += n;
    } else {
      clusters.push({ lab, rgb, pixels: n });
    }
  }

  const inks = clusters
    .filter((cluster) => cluster.pixels / opaque >= minShare)
    .sort((a, b) => b.pixels - a.pixels)
    .map((cluster) => ({ hex: rgbHex(cluster.rgb), share: Math.round((cluster.pixels / opaque) * 1000) / 1000 }));
  return { count: inks.length, capped, colors: inks };
}

/** Count and channel sums per 15-bit bin of the opaque pixels, leaving out antialiased blends when asked. */
function buildHistogram(image: ImageDataLike, skipBlends: boolean): { counts: Uint32Array; sums: Float64Array; pixels: number } {
  const { data, width, height } = image;
  const counts = new Uint32Array(32768);
  const sums = new Float64Array(32768 * 3);
  let pixels = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < OPAQUE_ALPHA) continue;
      if (skipBlends && isBlend(data, i, x > 0 && x < width - 1, y > 0 && y < height - 1, width)) continue;
      const bin = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      counts[bin]++;
      sums[bin * 3] += data[i];
      sums[bin * 3 + 1] += data[i + 1];
      sums[bin * 3 + 2] += data[i + 2];
      pixels++;
    }
  }
  return { counts, sums, pixels };
}

/**
 * True when the pixel at byte `i` is a blend of its neighbours on some axis: left and right,
 * above and below, or either diagonal (the inside corner where two lines meet ramps
 * diagonally).
 */
function isBlend(data: ArrayLike<number>, i: number, inRow: boolean, inColumn: boolean, width: number): boolean {
  const row = 4 * width;
  return (
    (inRow && blendOf(data, i, 4)) ||
    (inColumn && blendOf(data, i, row)) ||
    (inRow && inColumn && (blendOf(data, i, row + 4) || blendOf(data, i, row - 4)))
  );
}

/**
 * True when the pixel at byte `i` lies between its neighbours `stride` bytes before and after:
 * they differ clearly, both are opaque, and the pixel sits on the line between them, away
 * from either end.
 */
function blendOf(data: ArrayLike<number>, i: number, stride: number): boolean {
  const before = i - stride;
  const after = i + stride;
  if (data[before + 3] < OPAQUE_ALPHA || data[after + 3] < OPAQUE_ALPHA) return false;
  const dr = data[after] - data[before];
  const dg = data[after + 1] - data[before + 1];
  const db = data[after + 2] - data[before + 2];
  const span = dr * dr + dg * dg + db * db;
  if (span < BLEND_NEIGHBOUR_DISTANCE * BLEND_NEIGHBOUR_DISTANCE) return false;
  const pr = data[i] - data[before];
  const pg = data[i + 1] - data[before + 1];
  const pb = data[i + 2] - data[before + 2];
  const t = (pr * dr + pg * dg + pb * db) / span;
  if (t <= 0.05 || t >= 0.95) return false;
  const offR = pr - t * dr;
  const offG = pg - t * dg;
  const offB = pb - t * db;
  const allowed = Math.max(6, BLEND_OFF_LINE * Math.sqrt(span));
  return offR * offR + offG * offG + offB * offB <= allowed * allowed;
}
