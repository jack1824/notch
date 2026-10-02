import { layoutShift, mod } from "./layout";
import { assertImage, backgroundRgb, deltaE76, pixelRgb, rgbToLab, type Lab, type Rgb } from "./pixels";
import type { Hex } from "../types";
import type { ImageDataLike, RepeatGeometry } from "./types";

// The edge check (docs/BRANCH_AI_PLAN.md §4.1 "Edge check runs continuously", §6.1
// "Seamless edges"; docs/mockups/README-v2.md: "Real edge checking must compare pixels").
// The mockup always shows a pass (RepeatMaker.dc.html:140); this is the real check.
//
// A tile repeats seamlessly when the pixels on each side of every join continue each other.
// Two joins matter: the left-right seam (a tile's right edge against its neighbour's left
// edge) and the top-bottom seam (bottom edge against the top edge of the tile below). The
// layout moves the partner edge: with a drop the left edge of the next column starts
// drop px lower, so row y of the right edge meets row (y - drop) of the left edge; with a
// step the same happens along the top-bottom seam. Mirror tiles meet their own flipped edge.
//
// For every position along a seam the check takes 2px strips (the plan's width) on each side
// and measures two things, in CIE76 deltaE.
//
// Detail, pixel by pixel (motifs cut off at the edge, lines that do not meet):
//   seam      the difference across the join (outer strip of A against outer strip of B)
//   baseline  how much the tile changes over the same 2px inside itself, next to that edge
//             (A's inner strip against its outer strip, and the same for B), averaged
// and the detail mismatch is how much the join exceeds the baseline. On a flat background
// the baseline is 0 and this is the plan's rule exactly; on a textured scan (khadi slub, a
// watercolour wash) neighbouring pixels differ anyway, and without the baseline every
// textured tile would fail.
//
// Tone, with the grain averaged out (uneven light across a scan, a color drift): the same
// comparison between the strips' mean colors over a longer window along the edge (5% of
// it, at least 128 px). Grain averages away in the means while a step in tone keeps nearly
// its full size; subtracting a pixel baseline alone would shrink that step by the grain (a
// deltaE 7 step on a scan with grain of +-40 levels read as 1.7; it now reads about 6 to
// 6.7). The tone mismatch is the join's step less the tile's own change over 2px at that
// scale.
//
// A seam's mismatch is the larger of the two, as a whole-seam mean and over short stretches.
// Thresholds, per seam (CIE76 deltaE):
//   error    the mean mismatch over the whole seam is above 6 (the plan's starting value),
//            or any short stretch (a window of 1% of the edge, at least 16 px) is above 10,
//            the difference at which two colors read as different at a glance: a motif cut
//            off at the edge is a short stretch that a whole-seam mean would dilute.
//   warning  the mean is above 2.3 (one just-noticeable difference, so a faint line may
//            show), or a stretch is above 6.
//   pass     otherwise.
// The whole tile takes its worst seam's level.
//
// A known limit: a straight color boundary that runs exactly along the tile's edge (a stripe
// that starts at the edge) looks the same in pixels as a broken join, and is flagged. Moving
// the stripes so the edge falls inside one avoids it.

export type EdgeStatus = "pass" | "warning" | "error";
export type SeamId = "left_right" | "top_bottom";

export const EDGE_THRESHOLDS = {
  /** Strip width on each side of a join, in px (the plan's "2px"). */
  stripPx: 2,
  /** Mean mismatch over a seam: warning above one just-noticeable difference... */
  meanWarning: 2.3,
  /** ...error above the plan's deltaE 6. */
  meanError: 6,
  /** Mismatch over a short stretch: warning above 6... */
  stretchWarning: 6,
  /** ...error above 10, two colors that differ at a glance. */
  stretchError: 10,
  /**
   * The stretch window: 1% of the edge length, at least 16 px (1.4 mm at 300 DPI). Shorter
   * windows trip on heavy grain (a scan with pixel noise of +-40 levels warned at 8 px); a
   * motif cut off over 3 px of the edge still reads as an error at 16.
   */
  windowShare: 0.01,
  windowMinPx: 16,
  /** The tone window: 5% of the edge length, at least 128 px (the whole edge when shorter). */
  toneWindowShare: 0.05,
  toneWindowMinPx: 128,
} as const;

export interface EdgeCheckOptions extends RepeatGeometry {
  /** What shows through transparent pixels: the repeat's background color ("#RRGGBB" or "#RGB"). Default white, also for an unreadable value. */
  background?: Hex;
  /** How many worst positions to return. Default 5. */
  worstCount?: number;
}

/** A stretch of a seam that does not line up, in px along the edge of tile A (see SeamResult). */
export interface SeamMismatch {
  /** First and last-plus-one position (from < to; a stretch that wraps past the end is split in two). */
  from: number;
  to: number;
  /** The highest stretch mismatch inside it, deltaE. */
  peakDeltaE: number;
}

export interface SeamResult {
  seam: SeamId;
  /** Positions along the seam: the tile height for left_right, the width for top_bottom. */
  length: number;
  /** The partner edge's offset in px: position p on A's edge meets position (p - shiftPx) mod length on B's edge. */
  shiftPx: number;
  /** Mean difference across the join, before the baseline (the plan's raw number). */
  meanDeltaE: number;
  /** Mean change over 2px inside the tile next to the edges. */
  baselineDeltaE: number;
  /** The detail mismatch, max(0, meanDeltaE - baselineDeltaE). */
  detailMismatch: number;
  /** The tone mismatch: the step in the strips' mean colors across the join, less the tile's own change, averaged along the seam. */
  toneMismatch: number;
  /** The larger of the two: what the status is judged on. */
  meanMismatch: number;
  /** The worst stretch's mismatch (detail or tone). */
  peakMismatch: number;
  status: EdgeStatus;
  /**
   * Stretches above the stretch warning level, as positions on tile A's edge: rows of the
   * right edge for left_right, columns of the bottom edge for top_bottom. The matching part
   * of the opposite edge (left or top) is shifted by shiftPx. For outlining in the preview.
   */
  mismatches: SeamMismatch[];
}

/** One of the worst places on the tile's edges, for pointing at in the preview. */
export interface EdgePosition {
  seam: SeamId;
  /** Position along the seam, as in SeamResult.mismatches. */
  position: number;
  /** The stretch mismatch there, deltaE. */
  deltaE: number;
  /** The pixel on A's edge (right or bottom) and on the edge it meets (left or top), in the tile's own coordinates. */
  x: number;
  y: number;
  partnerX: number;
  partnerY: number;
}

export interface EdgeCheckResult {
  status: EdgeStatus;
  /** The worst seam's mean mismatch, deltaE (0 = the edges continue each other perfectly). */
  score: number;
  /** The worst stretch mismatch on any seam, deltaE. */
  peak: number;
  seams: SeamResult[];
  /** The worst positions across both seams, worst first, at least a window apart. */
  worst: EdgePosition[];
}

/** One side of a join: which way the tile is flipped (mirror) and which edge it shows. */
interface Side {
  flipX: boolean;
  flipY: boolean;
}

/**
 * Checks that a tile's opposite edges continue each other in the chosen layout. Throws a
 * RangeError for an image with no pixels or too little data (see assertImage). Reads only
 * the four 4px bands along the edges, so a 300 DPI tile costs about as much as its outline.
 */
export function checkEdges(image: ImageDataLike, options: EdgeCheckOptions): EdgeCheckResult {
  assertImage(image);
  const { width, height } = image;
  const background = backgroundRgb(options.background);
  const { drop, step } = layoutShift(options);
  const dropPx = Math.round(drop * height) % height;
  const stepPx = Math.round(step * width) % width;
  const plain: Side = { flipX: false, flipY: false };

  // Mirror: a plain tile meets a flipped one on each side; both pairings are checked.
  const mirror = options.layout === "mirror";
  const leftRightPairs: [Side, Side][] = mirror
    ? [[plain, { flipX: true, flipY: false }], [{ flipX: true, flipY: false }, plain]]
    : [[plain, plain]];
  const topBottomPairs: [Side, Side][] = mirror
    ? [[plain, { flipX: false, flipY: true }], [{ flipX: false, flipY: true }, plain]]
    : [[plain, plain]];

  const reader = new LabReader(image, background);
  const seams = [
    worstOf(leftRightPairs.map(([a, b]) => measureSeam(reader, "left_right", a, b, dropPx))),
    worstOf(topBottomPairs.map(([a, b]) => measureSeam(reader, "top_bottom", a, b, stepPx))),
  ];

  const worstCount = options.worstCount ?? 5;
  const worst = seams
    .flatMap((seam) => seam.positions)
    .sort((a, b) => b.deltaE - a.deltaE)
    .slice(0, worstCount);

  return {
    status: worstStatus(seams.map((seam) => seam.result.status)),
    score: round2(Math.max(...seams.map((seam) => seam.result.meanMismatch))),
    peak: round2(Math.max(...seams.map((seam) => seam.result.peakMismatch))),
    seams: seams.map((seam) => seam.result),
    worst,
  };
}

/** Caches Lab values per pixel, since the strips around a seam are read more than once. */
class LabReader {
  private cache = new Map<number, Lab>();
  constructor(
    readonly image: ImageDataLike,
    private background: Rgb,
  ) {}

  lab(x: number, y: number): Lab {
    const key = y * this.image.width + x;
    let lab = this.cache.get(key);
    if (!lab) {
      lab = rgbToLab(pixelRgb(this.image, x, y, this.background));
      this.cache.set(key, lab);
    }
    return lab;
  }

  /** Mean Lab of the pixels at `depths` (0 = on the edge) in from an edge, at one position. */
  strip(seam: SeamId, edge: "end" | "start", side: Side, position: number, depths: number[]): Lab {
    const { width, height } = this.image;
    const sum: Lab = [0, 0, 0];
    for (const depth of depths) {
      // Tile-local coordinates of this pixel, before the flip.
      let lx: number;
      let ly: number;
      if (seam === "left_right") {
        lx = edge === "end" ? width - 1 - depth : depth;
        ly = position;
      } else {
        lx = position;
        ly = edge === "end" ? height - 1 - depth : depth;
      }
      const [x, y] = this.source(lx, ly, side);
      const lab = this.lab(x, y);
      sum[0] += lab[0];
      sum[1] += lab[1];
      sum[2] += lab[2];
    }
    return [sum[0] / depths.length, sum[1] / depths.length, sum[2] / depths.length];
  }

  /** The source pixel a flipped tile shows at tile-local (lx, ly). */
  source(lx: number, ly: number, side: Side): [number, number] {
    const { width, height } = this.image;
    return [side.flipX ? width - 1 - lx : lx, side.flipY ? height - 1 - ly : ly];
  }
}

interface MeasuredSeam {
  result: SeamResult;
  positions: EdgePosition[];
}

/**
 * Measures one seam between tile A (its right or bottom edge, "end") and tile B (its left or
 * top edge, "start"), B shifted by `shiftPx` along the seam.
 */
function measureSeam(reader: LabReader, seam: SeamId, a: Side, b: Side, shiftPx: number): MeasuredSeam {
  const { width, height } = reader.image;
  const length = seam === "left_right" ? height : width;
  const depthAvailable = seam === "left_right" ? width : height;
  // 2px strips, or 1px on a tile narrower than 4px; the inner strips need room for both.
  const strip = Math.max(1, Math.min(EDGE_THRESHOLDS.stripPx, Math.floor(depthAvailable / 2)));
  const outer = range(0, strip);
  const inner = depthAvailable >= 2 * strip ? range(strip, 2 * strip) : null;

  const across = new Float64Array(length);
  const baseline = new Float64Array(length);
  // The strips' Lab colors per position (B's already lined up with A's), for the tone windows.
  const strips = {
    aOuter: new Float64Array(3 * length),
    bOuter: new Float64Array(3 * length),
    aInner: new Float64Array(3 * length),
    bInner: new Float64Array(3 * length),
  };
  for (let p = 0; p < length; p++) {
    const q = mod(p - shiftPx, length);
    const aOuter = reader.strip(seam, "end", a, p, outer);
    const bOuter = reader.strip(seam, "start", b, q, outer);
    across[p] = deltaE76(aOuter, bOuter);
    strips.aOuter.set(aOuter, 3 * p);
    strips.bOuter.set(bOuter, 3 * p);
    if (inner) {
      const aInner = reader.strip(seam, "end", a, p, inner);
      const bInner = reader.strip(seam, "start", b, q, inner);
      baseline[p] = (deltaE76(aInner, aOuter) + deltaE76(bOuter, bInner)) / 2;
      strips.aInner.set(aInner, 3 * p);
      strips.bInner.set(bInner, 3 * p);
    }
  }

  const meanDeltaE = mean(across);
  const baselineDeltaE = mean(baseline);
  const detailMismatch = Math.max(0, meanDeltaE - baselineDeltaE);

  // Stretch mismatch: window means of the join and of the baseline, then the excess. The seam
  // runs on into the next tile, so windows wrap around the end.
  const window = Math.min(length, Math.max(EDGE_THRESHOLDS.windowMinPx, Math.round(length * EDGE_THRESHOLDS.windowShare)));
  const detail = windowExcess(across, baseline, window);

  // Tone: the step between the strips' mean colors over a longer window, less the tile's own.
  const toneWindow = Math.min(length, Math.max(EDGE_THRESHOLDS.toneWindowMinPx, Math.round(length * EDGE_THRESHOLDS.toneWindowShare)));
  const tone = toneSteps(strips, inner !== null, toneWindow);
  const toneMismatch = Math.max(0, mean(tone));

  const meanMismatch = Math.max(detailMismatch, toneMismatch);
  const stretch = new Float64Array(length);
  let peakMismatch = 0;
  for (let p = 0; p < length; p++) {
    stretch[p] = Math.max(detail[p], tone[p]);
    peakMismatch = Math.max(peakMismatch, stretch[p]);
  }

  const status: EdgeStatus =
    meanMismatch > EDGE_THRESHOLDS.meanError || peakMismatch > EDGE_THRESHOLDS.stretchError
      ? "error"
      : meanMismatch > EDGE_THRESHOLDS.meanWarning || peakMismatch > EDGE_THRESHOLDS.stretchWarning
        ? "warning"
        : "pass";

  const mismatches = runsAbove(stretch, EDGE_THRESHOLDS.stretchWarning);
  const positions = peaks(stretch, window).map((p): EdgePosition => {
    const q = mod(p - shiftPx, length);
    const [x, y] = reader.source(seam === "left_right" ? width - 1 : p, seam === "left_right" ? p : height - 1, a);
    const [partnerX, partnerY] = reader.source(seam === "left_right" ? 0 : q, seam === "left_right" ? q : 0, b);
    return { seam, position: p, deltaE: round2(stretch[p]), x, y, partnerX, partnerY };
  });

  return {
    result: {
      seam,
      length,
      shiftPx,
      meanDeltaE: round2(meanDeltaE),
      baselineDeltaE: round2(baselineDeltaE),
      detailMismatch: round2(detailMismatch),
      toneMismatch: round2(toneMismatch),
      meanMismatch: round2(meanMismatch),
      peakMismatch: round2(peakMismatch),
      status,
      mismatches,
    },
    positions,
  };
}

/** For each position, the excess of the join over the baseline, averaged over a centred window that wraps. */
function windowExcess(across: Float64Array, baseline: Float64Array, window: number): Float64Array {
  const length = across.length;
  const out = new Float64Array(length);
  // Prefix sums over the seam laid out twice, so a window can run past the end.
  const prefix = new Float64Array(2 * length + 1);
  for (let i = 0; i < 2 * length; i++) prefix[i + 1] = prefix[i] + across[i % length] - baseline[i % length];
  const half = Math.floor(window / 2);
  for (let p = 0; p < length; p++) {
    const start = mod(p - half, length);
    const sum = prefix[start + window] - prefix[start];
    out[p] = Math.max(0, sum / window);
  }
  return out;
}

/**
 * For each position, the tone step across the join less the tile's own change, from the
 * strips' mean Lab over a centred window that wraps: deltaE(mean A outer, mean B outer) less
 * the average of deltaE(mean A inner, mean A outer) and deltaE(mean B outer, mean B inner).
 * Not clipped at 0, so grain does not push the seam's mean up; a stretch takes the larger of
 * this and the detail mismatch, which is never below 0.
 */
function toneSteps(
  strips: { aOuter: Float64Array; bOuter: Float64Array; aInner: Float64Array; bInner: Float64Array },
  hasInner: boolean,
  window: number,
): Float64Array {
  const length = strips.aOuter.length / 3;
  const prefix = (values: Float64Array) => {
    // Prefix sums per channel over the seam laid out twice, so a window can run past the end.
    const sums = new Float64Array(3 * (2 * length + 1));
    for (let i = 0; i < 2 * length; i++) {
      const j = i % length;
      for (let c = 0; c < 3; c++) sums[3 * (i + 1) + c] = sums[3 * i + c] + values[3 * j + c];
    }
    return sums;
  };
  const sums = {
    aOuter: prefix(strips.aOuter),
    bOuter: prefix(strips.bOuter),
    aInner: prefix(strips.aInner),
    bInner: prefix(strips.bInner),
  };
  const windowMean = (values: Float64Array, start: number): Lab => {
    const lab: Lab = [0, 0, 0];
    for (let c = 0; c < 3; c++) lab[c] = (values[3 * (start + window) + c] - values[3 * start + c]) / window;
    return lab;
  };
  const half = Math.floor(window / 2);
  const out = new Float64Array(length);
  for (let p = 0; p < length; p++) {
    const start = mod(p - half, length);
    const aOuter = windowMean(sums.aOuter, start);
    const bOuter = windowMean(sums.bOuter, start);
    const step = deltaE76(aOuter, bOuter);
    const own = hasInner
      ? (deltaE76(windowMean(sums.aInner, start), aOuter) + deltaE76(bOuter, windowMean(sums.bInner, start))) / 2
      : 0;
    out[p] = step - own;
  }
  return out;
}

/** Runs of positions where `values` is above `level`, split where they wrap past the end. */
function runsAbove(values: Float64Array, level: number): SeamMismatch[] {
  const runs: SeamMismatch[] = [];
  let start = -1;
  let peak = 0;
  for (let p = 0; p <= values.length; p++) {
    const above = p < values.length && values[p] > level;
    if (above) {
      if (start < 0) {
        start = p;
        peak = 0;
      }
      peak = Math.max(peak, values[p]);
    } else if (start >= 0) {
      runs.push({ from: start, to: p, peakDeltaE: round2(peak) });
      start = -1;
    }
  }
  return runs;
}

/** Positions of the highest values, worst first, at least `spacing` apart (wrapping), skipping zeros. */
function peaks(values: Float64Array, spacing: number, count = 5): number[] {
  const order = Array.from(values.keys())
    .filter((p) => values[p] > 0)
    .sort((a, b) => values[b] - values[a]);
  const picked: number[] = [];
  for (const p of order) {
    if (picked.length >= count) break;
    if (picked.every((q) => circularDistance(p, q, values.length) >= spacing)) picked.push(p);
  }
  return picked;
}

function circularDistance(a: number, b: number, length: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, length - d);
}

/** Of several pairings of the same seam (mirror), the one that matches worst. */
function worstOf(measured: MeasuredSeam[]): MeasuredSeam {
  return measured.reduce((worst, next) =>
    rank(next.result.status) > rank(worst.result.status) ||
    (rank(next.result.status) === rank(worst.result.status) && next.result.peakMismatch > worst.result.peakMismatch)
      ? next
      : worst,
  );
}

function worstStatus(statuses: EdgeStatus[]): EdgeStatus {
  return statuses.reduce((worst, next) => (rank(next) > rank(worst) ? next : worst), "pass" as EdgeStatus);
}

function rank(status: EdgeStatus): number {
  return status === "error" ? 2 : status === "warning" ? 1 : 0;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, i) => from + i);
}

function mean(values: Float64Array): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += value;
  return sum / values.length;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
