import { rgbToHex, hexToRgb } from "../color";
import type { Hex } from "../types";
import type { ColorRun } from "./types";

// Warp and weft color sequences for the Weave Draft Studio (docs/BRANCH_AI_PLAN.md §4.3,
// line 119: "Warp and weft color sequences"). A sequence is a list of runs, such as 6 indigo
// then 2 madder, that repeats across the ends or down the picks. That is the mockup's stripe
// (WeaveStudio.dc.html:114, madder on every end where i % 8 is 6 or 7). WIF files store one
// color per thread, so `compressColors` turns those back into the shortest repeating runs.

const HEX_PATTERN = /^#[0-9A-F]{6}$/i;

/** True for "#8E3328" or "#8e3328" (the "#" and six digits are required). */
export function isHex(value: unknown): value is Hex {
  return typeof value === "string" && HEX_PATTERN.test(value);
}

/** "#8e3328" → "#8E3328". Throws on anything that is not a 6-digit hex color. */
export function normalizeHex(hex: string): Hex {
  if (!isHex(hex)) throw new RangeError(`Expected a color like #8E3328, got "${hex}".`);
  return rgbToHex(hexToRgb(hex));
}

/**
 * Cleans a run list: uppercase hex, whole counts, no empty runs, and neighbours of the same
 * color merged. Throws on a malformed hex. The order is kept, so a stripe stays aligned.
 */
export function normalizeRuns(runs: readonly ColorRun[]): ColorRun[] {
  const out: ColorRun[] = [];
  for (const run of runs) {
    const count = Math.round(run.count);
    if (!Number.isFinite(count) || count <= 0) continue;
    const hex = normalizeHex(run.hex);
    const last = out[out.length - 1];
    if (last && last.hex === hex) last.count += count;
    else out.push({ hex, count });
  }
  return out;
}

/** Threads in one repeat of the sequence. */
export function runsLength(runs: readonly ColorRun[]): number {
  return runs.reduce((sum, run) => sum + Math.max(0, Math.round(run.count)), 0);
}

/**
 * The color of thread `index` (0-based) when the sequence repeats. An empty sequence gives
 * `fallback`.
 */
export function colorAt(runs: readonly ColorRun[], index: number, fallback: Hex): Hex {
  const total = runsLength(runs);
  if (total === 0) return fallback;
  let position = ((index % total) + total) % total;
  for (const run of runs) {
    const count = Math.max(0, Math.round(run.count));
    if (position < count) return run.hex;
    position -= count;
  }
  return fallback;
}

/** One color per thread for `threads` threads. */
export function expandRuns(runs: readonly ColorRun[], threads: number, fallback: Hex): Hex[] {
  const total = runsLength(runs);
  if (total === 0) return Array.from({ length: threads }, () => fallback);
  const repeat: Hex[] = [];
  for (const run of runs) {
    for (let k = 0; k < Math.round(run.count); k++) repeat.push(run.hex);
  }
  return Array.from({ length: threads }, (_, i) => repeat[i % repeat.length]);
}

/**
 * The length of the shortest repeat of a sequence: the smallest p where every item equals the
 * one p places later. The last repeat may be cut short, so A B C D A B gives 4. A sequence
 * that never repeats gives its own length, an empty one 0. Uses a KMP prefix table.
 */
export function shortestPeriod(items: readonly (string | number | boolean)[]): number {
  const n = items.length;
  if (n === 0) return 0;
  const prefix = new Array<number>(n).fill(0);
  for (let i = 1, k = 0; i < n; i++) {
    while (k > 0 && items[i] !== items[k]) k = prefix[k - 1];
    if (items[i] === items[k]) k++;
    prefix[i] = k;
  }
  return n - prefix[n - 1];
}

/**
 * The shortest repeating runs that give exactly these per-thread colors when repeated, e.g.
 * indigo x6, madder x2, indigo x6, madder x2 → [indigo 6, madder 2]. Uses the shortest period
 * of the sequence, so a partial last repeat still compresses.
 */
export function compressColors(colors: readonly Hex[]): ColorRun[] {
  if (colors.length === 0) return [];
  const upper = colors.map((hex) => normalizeHex(hex));
  return normalizeRuns(upper.slice(0, shortestPeriod(upper)).map((hex) => ({ hex, count: 1 })));
}
