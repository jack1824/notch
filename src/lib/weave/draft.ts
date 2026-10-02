import { isHex, normalizeRuns } from "./colors";
import {
  DEFAULT_EPI,
  DEFAULT_PPI,
  INDIGO,
  KORA,
  WEAVE_LIMITS,
  type ColorRun,
  type Draft,
} from "./types";

// The draft model for the Weave Draft Studio (docs/BRANCH_AI_PLAN.md §4.3, lines 116-123;
// docs/SCREENS.md §18, lines 253-258): building a draft, checking it against the v1 limits,
// cleaning a stored row, and the edits the grid editor makes. Every edit is pure: it returns
// a new draft and keeps any other fields (id, name) of the object passed in, so the UI can
// pass a whole `weave_drafts` row.
//
// Edits behind the mockup's grids (WeaveStudio.dc.html:44, "click cells in the threading,
// tie-up or treadling to make it your own"):
// - A threading or treadling column holds one mark. Clicking an empty cell moves the mark
//   there; clicking the marked cell clears it (the end is on no shaft, the pick has no
//   treadle), so the float check shows the thread never interlaces.
// - A tie-up cell switches that shaft on or off for the treadle.
// - Fewer shafts or treadles fold the higher ones back (shaft 6 of 8 becomes shaft 2 of 4),
//   so a straight draw stays a straight draw and no end loses its shaft; the tie-up drops
//   the removed shafts and treadles. More shafts or treadles add empty ones.
// - More ends or picks repeat the existing threading or treadling; fewer cut from the end.

const { minShafts, maxShafts, minTreadles, maxTreadles, minEnds, maxEnds, minPicks, maxPicks, minDensity, maxDensity } =
  WEAVE_LIMITS;

/** Rounds and keeps within [min, max]; NaN becomes min. */
export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return Number.isNaN(value) ? min : value > 0 ? max : min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** "4 shafts, 2 treadles", the library's line under each weave (WeaveStudio.dc.html:106). */
export function loomLabel(shafts: number, treadles: number): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return `${plural(shafts, "shaft")}, ${plural(treadles, "treadle")}`;
}

/** Ends and picks of a draft: the drawdown's width and height in threads. */
export function draftSize(draft: Pick<Draft, "threading" | "treadling">): { ends: number; picks: number } {
  return { ends: draft.threading.length, picks: draft.treadling.length };
}

/** Shaft of end i on a straight draw: 0, 1, 2, 3, 0, 1... (WeaveStudio.dc.html:117). */
export function straightDraw(ends: number, shafts: number): number[] {
  return Array.from({ length: ends }, (_, i) => i % shafts);
}

/** Shaft of end i on a point draw up and back: 0, 1, 2, 3, 2, 1, 0, 1... (2 x shafts - 2 a repeat). */
export function pointAt(i: number, shafts: number): number {
  if (shafts < 2) return 0;
  const repeat = 2 * shafts - 2;
  const k = i % repeat;
  return k < shafts ? k : repeat - k;
}

/** A whole point draw for `ends` ends. */
export function pointDraw(ends: number, shafts: number): number[] {
  return Array.from({ length: ends }, (_, i) => pointAt(i, shafts));
}

/**
 * An empty draft to draw from scratch: nothing threaded, nothing tied up, no treadling.
 * Sizes are clamped to the v1 limits.
 */
export function blankDraft(
  size: { shafts?: number; treadles?: number; ends?: number; picks?: number } = {},
): Draft {
  const shafts = clampInt(size.shafts ?? 4, minShafts, maxShafts);
  const treadles = clampInt(size.treadles ?? 4, minTreadles, maxTreadles);
  const ends = clampInt(size.ends ?? 24, minEnds, maxEnds);
  const picks = clampInt(size.picks ?? 24, minPicks, maxPicks);
  return {
    shafts,
    treadles,
    threading: Array.from({ length: ends }, () => null),
    tieup: Array.from({ length: treadles }, () => []),
    treadling: Array.from({ length: picks }, () => null),
    warp_colors: [{ hex: INDIGO, count: 1 }],
    weft_colors: [{ hex: KORA, count: 1 }],
    epi: DEFAULT_EPI,
    ppi: DEFAULT_PPI,
  };
}

const isIndex = (value: unknown, size: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < size;

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function runProblems(runs: unknown, label: string): string[] {
  if (!Array.isArray(runs) || runs.length === 0) return [`Give the ${label} at least one color.`];
  const bad = runs.some(
    (run) =>
      typeof run !== "object" ||
      run === null ||
      !isHex((run as ColorRun).hex) ||
      !inRange((run as ColorRun).count, 1, maxEnds * maxPicks),
  );
  return bad ? [`Each ${label} color needs a hex value like #8E3328 and a count of at least 1.`] : [];
}

/**
 * What is wrong with a draft, as plain sentences; empty when it is valid. Checks the v1
 * limits (§4.3, line 118), every index against the shaft and treadle counts, the colors and
 * the densities. Use it before saving.
 */
export function draftProblems(draft: Draft): string[] {
  const problems: string[] = [];
  const shaftsOk = inRange(draft.shafts, minShafts, maxShafts);
  const treadlesOk = inRange(draft.treadles, minTreadles, maxTreadles);
  if (!shaftsOk) problems.push(`Use ${minShafts} to ${maxShafts} shafts.`);
  if (!treadlesOk) problems.push(`Use ${minTreadles} to ${maxTreadles} treadles.`);

  if (!Array.isArray(draft.threading) || !inRange(draft.threading.length, minEnds, maxEnds)) {
    problems.push(`Use ${minEnds} to ${maxEnds} ends.`);
  } else if (shaftsOk && draft.threading.some((s) => s !== null && !isIndex(s, draft.shafts))) {
    problems.push(`Thread every end on one of the ${draft.shafts} shafts, or leave it empty.`);
  }

  if (!Array.isArray(draft.treadling) || !inRange(draft.treadling.length, minPicks, maxPicks)) {
    problems.push(`Use ${minPicks} to ${maxPicks} picks.`);
  } else if (treadlesOk && draft.treadling.some((t) => t !== null && !isIndex(t, draft.treadles))) {
    problems.push(`Give every pick one of the ${draft.treadles} treadles, or leave it empty.`);
  }

  if (!Array.isArray(draft.tieup) || (treadlesOk && draft.tieup.length !== draft.treadles)) {
    problems.push("The tie-up needs one column for each treadle.");
  } else if (
    shaftsOk &&
    draft.tieup.some(
      (lifts) =>
        !Array.isArray(lifts) ||
        lifts.some((s, k) => !isIndex(s, draft.shafts) || (k > 0 && s <= lifts[k - 1])),
    )
  ) {
    problems.push(`Tie each treadle only to shafts 1 to ${draft.shafts}, each shaft once.`);
  }

  problems.push(...runProblems(draft.warp_colors, "warp"), ...runProblems(draft.weft_colors, "weft"));
  if (!inRange(draft.epi, minDensity, maxDensity)) problems.push(`Ends per inch must be ${minDensity} to ${maxDensity}.`);
  if (!inRange(draft.ppi, minDensity, maxDensity)) problems.push(`Picks per inch must be ${minDensity} to ${maxDensity}.`);
  return problems;
}

/** True when `draftProblems` finds nothing. */
export function isValidDraft(draft: Draft): boolean {
  return draftProblems(draft).length === 0;
}

function cleanRuns(value: unknown, fallback: string): ColorRun[] {
  if (Array.isArray(value)) {
    const usable = value.filter(
      (run): run is ColorRun =>
        typeof run === "object" && run !== null && isHex(run.hex) && typeof run.count === "number",
    );
    const runs = normalizeRuns(usable.map((run) => ({ hex: run.hex, count: Math.min(run.count, maxEnds * maxPicks) })));
    if (runs.length > 0) return runs;
  }
  return [{ hex: fallback, count: 1 }];
}

/**
 * Turns anything shaped roughly like a draft (a stored row, a jsonb column, an old version)
 * into a valid one: counts clamped to the limits, out-of-range shafts and treadles cleared,
 * the tie-up sorted and sized to the treadles, missing colors and densities defaulted. Other
 * fields are kept.
 */
export function normalizeDraft<T extends Partial<Draft>>(input: T): T & Draft {
  const shafts = clampInt(Number(input.shafts ?? 4), minShafts, maxShafts);
  const treadles = clampInt(Number(input.treadles ?? 4), minTreadles, maxTreadles);
  const cleanIndex = (value: unknown, size: number) => (isIndex(value, size) ? value : null);

  const rawThreading = Array.isArray(input.threading) ? input.threading.slice(0, maxEnds) : [];
  const threading = rawThreading.length > 0 ? rawThreading.map((s) => cleanIndex(s, shafts)) : [null];
  const rawTreadling = Array.isArray(input.treadling) ? input.treadling.slice(0, maxPicks) : [];
  const treadling = rawTreadling.length > 0 ? rawTreadling.map((t) => cleanIndex(t, treadles)) : [null];

  const rawTieup = Array.isArray(input.tieup) ? input.tieup : [];
  const tieup = Array.from({ length: treadles }, (_, t) => {
    const lifts = Array.isArray(rawTieup[t]) ? rawTieup[t] : [];
    return [...new Set(lifts.filter((s): s is number => isIndex(s, shafts)))].sort((a, b) => a - b);
  });

  return {
    ...input,
    shafts,
    treadles,
    threading,
    tieup,
    treadling,
    warp_colors: cleanRuns(input.warp_colors, INDIGO),
    weft_colors: cleanRuns(input.weft_colors, KORA),
    epi: clampInt(Number(input.epi ?? DEFAULT_EPI), minDensity, maxDensity),
    ppi: clampInt(Number(input.ppi ?? DEFAULT_PPI), minDensity, maxDensity),
  };
}

function assertCell(index: number, size: number, what: string) {
  if (!isIndex(index, size)) throw new RangeError(`${what} ${index} is outside the draft (0 to ${size - 1}).`);
}

/**
 * Click on the threading grid: puts `end` on `shaft`, or clears it when it is already there.
 * Both are 0-based. Throws when either is outside the draft.
 */
export function toggleThreading<T extends Draft>(draft: T, end: number, shaft: number): T {
  assertCell(end, draft.threading.length, "End");
  assertCell(shaft, draft.shafts, "Shaft");
  const threading = draft.threading.slice();
  threading[end] = threading[end] === shaft ? null : shaft;
  return { ...draft, threading };
}

/** Click on the tie-up: ties `shaft` to `treadle`, or unties it. Both 0-based. */
export function toggleTieup<T extends Draft>(draft: T, treadle: number, shaft: number): T {
  assertCell(treadle, draft.treadles, "Treadle");
  assertCell(shaft, draft.shafts, "Shaft");
  const tieup = draft.tieup.map((lifts) => lifts.slice());
  const lifts = tieup[treadle] ?? [];
  tieup[treadle] = lifts.includes(shaft)
    ? lifts.filter((s) => s !== shaft)
    : [...lifts, shaft].sort((a, b) => a - b);
  return { ...draft, tieup };
}

/** Click on the treadling grid: gives `pick` that treadle, or clears it. Both 0-based. */
export function toggleTreadling<T extends Draft>(draft: T, pick: number, treadle: number): T {
  assertCell(pick, draft.treadling.length, "Pick");
  assertCell(treadle, draft.treadles, "Treadle");
  const treadling = draft.treadling.slice();
  treadling[pick] = treadling[pick] === treadle ? null : treadle;
  return { ...draft, treadling };
}

/** The shaft stepper: 2 to 8 shafts (clamped). Higher shafts fold back, see the header. */
export function setShafts<T extends Draft>(draft: T, shafts: number): T {
  const next = clampInt(shafts, minShafts, maxShafts);
  if (next === draft.shafts) return draft;
  return {
    ...draft,
    shafts: next,
    threading: draft.threading.map((s) => (s === null ? null : s % next)),
    tieup: draft.tieup.map((lifts) => lifts.filter((s) => s < next)),
  };
}

/** The treadle stepper: 2 to 10 treadles (clamped). Higher treadles fold back. */
export function setTreadles<T extends Draft>(draft: T, treadles: number): T {
  const next = clampInt(treadles, minTreadles, maxTreadles);
  if (next === draft.treadles) return draft;
  const tieup = Array.from({ length: next }, (_, t) => (draft.tieup[t] ?? []).slice());
  return {
    ...draft,
    treadles: next,
    tieup,
    treadling: draft.treadling.map((t) => (t === null ? null : t % next)),
  };
}

function resizeRepeating<V>(values: readonly V[], length: number, empty: V): V[] {
  if (values.length === 0) return Array.from({ length }, () => empty);
  return Array.from({ length }, (_, i) => values[i % values.length]);
}

/** Draft width, 1 to 400 ends (clamped). Extra ends repeat the threading. */
export function setEnds<T extends Draft>(draft: T, ends: number): T {
  const next = clampInt(ends, minEnds, maxEnds);
  if (next === draft.threading.length) return draft;
  return { ...draft, threading: resizeRepeating(draft.threading, next, null) };
}

/** Draft height, 1 to 400 picks (clamped). Extra picks repeat the treadling. */
export function setPicks<T extends Draft>(draft: T, picks: number): T {
  const next = clampInt(picks, minPicks, maxPicks);
  if (next === draft.treadling.length) return draft;
  return { ...draft, treadling: resizeRepeating(draft.treadling, next, null) };
}

function requireRuns(runs: readonly ColorRun[], label: string): ColorRun[] {
  const clean = normalizeRuns(runs);
  if (clean.length === 0) throw new RangeError(`Give the ${label} at least one color.`);
  return clean;
}

/** Sets the warp color sequence (cleaned with `normalizeRuns`; needs at least one color). */
export function setWarpColors<T extends Draft>(draft: T, runs: readonly ColorRun[]): T {
  return { ...draft, warp_colors: requireRuns(runs, "warp") };
}

/** Sets the weft color sequence (cleaned with `normalizeRuns`; needs at least one color). */
export function setWeftColors<T extends Draft>(draft: T, runs: readonly ColorRun[]): T {
  return { ...draft, weft_colors: requireRuns(runs, "weft") };
}

/** The EPI and PPI fields (WeaveStudio.dc.html:88-89), clamped to whole numbers 1 to 500. */
export function setDensity<T extends Draft>(draft: T, density: { epi?: number; ppi?: number }): T {
  return {
    ...draft,
    epi: density.epi === undefined ? draft.epi : clampInt(density.epi, minDensity, maxDensity),
    ppi: density.ppi === undefined ? draft.ppi : clampInt(density.ppi, minDensity, maxDensity),
  };
}
