import { hexToRgb, rgbToHex } from "../color";
import { nearestName } from "../palette";
import type { ImageDataLike, SourceColor } from "./types";

// The print's colors for Colorway Studio: "Quantize to N colors (default 6, adjustable 2–16),
// show the color list" (docs/BRANCH_AI_PLAN.md §4.2, line 109; docs/SCREENS.md §16, line 242).
// Synchronous, deterministic (the same pixels always give the same colors in the same order)
// and exact for indexed designs: a print with N colors or fewer gets exactly its own colors
// back. Pure, so it runs in a Web Worker, on the main thread or in tests.
//
// Not node-vibrant (src/lib/palette-extract.ts): that one drops pure white, which is often a
// print's ground, works on a 128 px copy and is asynchronous. Colorway Studio needs every
// color, at full size, in a stable order, because a saved colorway's palette is matched to the
// source colors by position (types.ts).
//
// How: count the opaque pixels' exact colors (up to 4,096 of them; past that, in 32,768 bins
// of 5 bits per channel), split the colors into N groups by variance (median cut, splitting
// where the two halves have the least squared error), refine the groups a few rounds
// (k-means), then stand each group for its own most used color when that color is at least
// half the group (so a flat print keeps its exact hexes), else for the group's mean.
//
// The count is exact: min(N, the print's colors) every time. Refining can empty a group, and
// two groups can round to one hex, which used to give N - 1 colors now and then; a saved
// colorway is matched to extractColors(print, palette.length) by position (types.ts), so a
// short count reopened it on different colors. When that happens, the pixel color that loses
// the most (pixels times squared distance to its nearest color) is added as a color of its
// own, until the count is right.

/** The plan's limits for N: 2 to 16, default 6. */
export const COLOR_COUNT = { min: 2, max: 16, default: 6 } as const;

/** Pixels more transparent than this are not part of the print (a motif on a clear ground). */
export const ALPHA_THRESHOLD = 128;

/** Past this many exact colors (a photo or a scan), colors are counted in bins instead. */
const EXACT_LIMIT = 4096;
/** k-means rounds after the median cut; it usually settles in two or three. */
const REFINE_ROUNDS = 8;
/** A group's most used color stands for it when it is at least this share of the group. */
const SNAP_SHARE = 0.5;

/** N for the quantizer, kept inside the plan's 2 to 16; anything unreadable gives the default 6. */
export function clampColorCount(n: number): number {
  if (!Number.isFinite(n)) return COLOR_COUNT.default;
  return Math.min(COLOR_COUNT.max, Math.max(COLOR_COUNT.min, Math.round(n)));
}

/** Throws when the pixel buffer does not match the size, so a bad image fails loudly, not silently. */
export function assertImageData(image: ImageDataLike): void {
  const { width, height, data } = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 0 || height < 0) {
    throw new Error(`Expected a whole-number image size, got ${width} x ${height}`);
  }
  if (data.length !== width * height * 4) {
    throw new Error(`Expected ${width * height * 4} bytes of RGBA for a ${width} x ${height} image, got ${data.length}`);
  }
}

/** A color and how many pixels it stands for; r, g and b may be fractional (a bin's mean). */
interface Point {
  r: number;
  g: number;
  b: number;
  w: number;
}

/** The opaque pixels as weighted colors: exact colors when there are few, else 5-bit bins. */
function collectPoints(image: ImageDataLike, alphaThreshold: number): Point[] {
  const { data } = image;
  const exact = new Map<number, number>();
  let overflow = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < alphaThreshold) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    const count = exact.get(key);
    if (count !== undefined) {
      exact.set(key, count + 1);
    } else if (exact.size < EXACT_LIMIT) {
      exact.set(key, 1);
    } else {
      overflow = true;
      break;
    }
  }
  if (!overflow) {
    // Map order is first-seen order, so the points (and every tie later) are deterministic.
    return [...exact].map(([key, w]) => ({ r: key >> 16, g: (key >> 8) & 255, b: key & 255, w }));
  }

  const bins = 1 << 15;
  const weight = new Uint32Array(bins);
  const sumR = new Float64Array(bins);
  const sumG = new Float64Array(bins);
  const sumB = new Float64Array(bins);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < alphaThreshold) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    weight[bin] += 1;
    sumR[bin] += r;
    sumG[bin] += g;
    sumB[bin] += b;
  }
  const points: Point[] = [];
  for (let bin = 0; bin < bins; bin += 1) {
    const w = weight[bin];
    if (w > 0) points.push({ r: sumR[bin] / w, g: sumG[bin] / w, b: sumB[bin] / w, w });
  }
  return points;
}

/** Running sums for a group of points: weight, weighted channels and weighted squares. */
interface Sums {
  w: number;
  r: number;
  g: number;
  b: number;
  rr: number;
  gg: number;
  bb: number;
}

const emptySums = (): Sums => ({ w: 0, r: 0, g: 0, b: 0, rr: 0, gg: 0, bb: 0 });

function addPoint(sums: Sums, p: Point): void {
  sums.w += p.w;
  sums.r += p.w * p.r;
  sums.g += p.w * p.g;
  sums.b += p.w * p.b;
  sums.rr += p.w * p.r * p.r;
  sums.gg += p.w * p.g * p.g;
  sums.bb += p.w * p.b * p.b;
}

function sumsOf(points: readonly Point[]): Sums {
  const sums = emptySums();
  for (const p of points) addPoint(sums, p);
  return sums;
}

/** Weighted squared error of a group around its mean: how much one color would lose. */
function squaredError(s: Sums): number {
  if (s.w === 0) return 0;
  return Math.max(0, s.rr + s.gg + s.bb - (s.r * s.r + s.g * s.g + s.b * s.b) / s.w);
}

type Channel = "r" | "g" | "b";

/** Splits a group in two along its widest channel, where the two halves lose the least. */
function split(points: readonly Point[]): [Point[], Point[]] {
  const s = sumsOf(points);
  const variance = (sq: number, sum: number) => sq / s.w - (sum / s.w) ** 2;
  const spread: [Channel, number][] = [
    ["r", variance(s.rr, s.r)],
    ["g", variance(s.gg, s.g)],
    ["b", variance(s.bb, s.b)],
  ];
  const channel = spread.reduce((best, next) => (next[1] > best[1] ? next : best))[0];
  // Array.prototype.sort is stable, so equal values keep their first-seen order.
  const sorted = [...points].sort((a, b) => a[channel] - b[channel]);

  const left = emptySums();
  let bestIndex = 0;
  let bestError = Infinity;
  for (let i = 0; i < sorted.length - 1; i += 1) {
    addPoint(left, sorted[i]);
    const right: Sums = {
      w: s.w - left.w,
      r: s.r - left.r,
      g: s.g - left.g,
      b: s.b - left.b,
      rr: s.rr - left.rr,
      gg: s.gg - left.gg,
      bb: s.bb - left.bb,
    };
    const error = squaredError(left) + squaredError(right);
    if (error < bestError) {
      bestError = error;
      bestIndex = i;
    }
  }
  return [sorted.slice(0, bestIndex + 1), sorted.slice(bestIndex + 1)];
}

/** Median cut by variance: split the group that loses the most until there are k groups. */
function medianCut(points: readonly Point[], k: number): Point[][] {
  const groups: Point[][] = [[...points]];
  while (groups.length < k) {
    let worst = -1;
    let worstError = 0;
    groups.forEach((group, index) => {
      if (group.length < 2) return;
      const error = squaredError(sumsOf(group));
      if (error > worstError) {
        worst = index;
        worstError = error;
      }
    });
    if (worst < 0) break;
    const [a, b] = split(groups[worst]);
    groups.splice(worst, 1, a, b);
  }
  return groups;
}

/** RGB triples packed as [r0, g0, b0, r1, ...]. */
export type RgbList = readonly number[];

/** The index of the nearest color in an RgbList (RGB distance); ties go to the earlier one. */
export function nearestIndex(colors: RgbList, r: number, g: number, b: number): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let j = 0; j < colors.length; j += 3) {
    const dr = r - colors[j];
    const dg = g - colors[j + 1];
    const db = b - colors[j + 2];
    const distance = dr * dr + dg * dg + db * db;
    if (distance < bestDistance) {
      best = j / 3;
      bestDistance = distance;
    }
  }
  return best;
}

function packRgb(colors: readonly { r: number; g: number; b: number }[]): number[] {
  return colors.flatMap((c) => [c.r, c.g, c.b]);
}

/** k-means rounds from the median cut's groups; returns each point's group. */
function refine(points: readonly Point[], groups: readonly Point[][]): { centers: Point[]; assignment: Int32Array } {
  let centers: Point[] = groups.map((group) => {
    const s = sumsOf(group);
    return { r: s.r / s.w, g: s.g / s.w, b: s.b / s.w, w: s.w };
  });
  const assignment = new Int32Array(points.length).fill(-1);
  for (let round = 0; round < REFINE_ROUNDS; round += 1) {
    const packed = packRgb(centers);
    let changed = false;
    points.forEach((p, i) => {
      const j = nearestIndex(packed, p.r, p.g, p.b);
      if (assignment[i] !== j) {
        assignment[i] = j;
        changed = true;
      }
    });
    if (!changed) break;
    const sums = centers.map(emptySums);
    points.forEach((p, i) => addPoint(sums[assignment[i]], p));
    // An emptied group keeps its center (with no weight) and is dropped at the end.
    centers = centers.map((center, j) =>
      sums[j].w > 0 ? { r: sums[j].r / sums[j].w, g: sums[j].g / sums[j].w, b: sums[j].b / sums[j].w, w: sums[j].w } : { ...center, w: 0 },
    );
  }
  return { centers, assignment };
}

export interface ExtractOptions {
  /** Pixels with alpha below this are left out. Default 128. */
  alphaThreshold?: number;
}

/**
 * The print's colors, most pixels first; ties in hex order. Exactly min(`count`, the print's
 * colors) of them, `count` clamped to 2–16. Each has its nearest curated name. [] for an
 * empty or fully transparent image.
 *
 * Exact when the print has `count` colors or fewer. Otherwise every opaque pixel is counted
 * against its nearest returned color, so the counts are what recolor() will change.
 */
export function extractColors(image: ImageDataLike, count: number = COLOR_COUNT.default, options: ExtractOptions = {}): SourceColor[] {
  assertImageData(image);
  const k = clampColorCount(count);
  const points = collectPoints(image, options.alphaThreshold ?? ALPHA_THRESHOLD);
  const total = points.reduce((sum, p) => sum + p.w, 0);
  if (total === 0) return [];

  let colors: { r: number; g: number; b: number }[];
  if (points.length <= k) {
    colors = points.map((p) => ({ r: Math.round(p.r), g: Math.round(p.g), b: Math.round(p.b) }));
  } else {
    const { centers, assignment } = refine(points, medianCut(points, k));
    // Each group's most used color, the one that stands for it when it is most of the group.
    const top: (Point | null)[] = centers.map(() => null);
    points.forEach((p, i) => {
      const current = top[assignment[i]];
      if (current === null || p.w > current.w) top[assignment[i]] = p;
    });
    colors = [];
    centers.forEach((center, j) => {
      if (center.w === 0) return;
      const most = top[j];
      const pick = most !== null && most.w >= SNAP_SHARE * center.w ? most : center;
      colors.push({ r: Math.round(pick.r), g: Math.round(pick.g), b: Math.round(pick.b) });
    });
  }

  let counted = countAgainst(points, colors);
  const wanted = Math.min(k, points.length);
  for (let round = 0; counted.length < wanted && round < wanted; round += 1) {
    const packed = packRgb(counted);
    let far = -1;
    let farLoss = 0;
    points.forEach((p, i) => {
      const c = counted[nearestIndex(packed, p.r, p.g, p.b)];
      const loss = p.w * ((p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2);
      if (loss > farLoss) {
        far = i;
        farLoss = loss;
      }
    });
    if (far < 0) break;
    const p = points[far];
    counted = countAgainst(points, [...counted, { r: Math.round(p.r), g: Math.round(p.g), b: Math.round(p.b) }]);
  }

  return counted
    .map(({ hex, count }) => ({ hex, name: nearestName(hex).name as string, count, share: count / total }))
    .sort((a, b) => b.count - a.count || (a.hex < b.hex ? -1 : a.hex > b.hex ? 1 : 0));
}

/**
 * Every point counted against its nearest color, colors that round to one hex merged, and
 * colors no pixel is nearest to left out.
 */
function countAgainst(points: readonly Point[], colors: readonly { r: number; g: number; b: number }[]): { hex: string; r: number; g: number; b: number; count: number }[] {
  const byHex = new Map<string, { r: number; g: number; b: number }>();
  for (const color of colors) {
    const hex = rgbToHex([color.r, color.g, color.b]);
    if (!byHex.has(hex)) byHex.set(hex, { r: color.r, g: color.g, b: color.b });
  }
  const list = [...byHex].map(([hex, color]) => ({ hex, ...color, count: 0 }));
  const packed = packRgb(list);
  for (const p of points) list[nearestIndex(packed, p.r, p.g, p.b)].count += p.w;
  return list.filter((color) => color.count > 0);
}

/**
 * Which source color is the print's ground: the one most of the image's outer edge falls on
 * (ties go to the larger color). For the "Background" row (Colorways.dc.html:108) and for
 * swapping grounds when generating. 0 when the edge is transparent; -1 with no colors.
 */
export function backgroundIndex(image: ImageDataLike, colors: readonly Pick<SourceColor, "hex">[], options: ExtractOptions = {}): number {
  assertImageData(image);
  if (colors.length === 0) return -1;
  const { width, height, data } = image;
  const threshold = options.alphaThreshold ?? ALPHA_THRESHOLD;
  const packed = colors.flatMap((color) => hexToRgb(color.hex));
  const tally = new Array<number>(colors.length).fill(0);
  const visit = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    if (data[i + 3] < threshold) return;
    tally[nearestIndex(packed, data[i], data[i + 1], data[i + 2])] += 1;
  };
  for (let x = 0; x < width; x += 1) {
    visit(x, 0);
    if (height > 1) visit(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    visit(0, y);
    if (width > 1) visit(width - 1, y);
  }
  let best = 0;
  tally.forEach((n, j) => {
    if (n > tally[best]) best = j;
  });
  return best;
}
