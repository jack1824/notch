import { clampInt, loomLabel, pointAt, pointDraw, straightDraw } from "./draft";
import {
  DEFAULT_EPI,
  DEFAULT_PPI,
  INDIGO,
  KORA,
  MADDER,
  WEAVE_LIMITS,
  type ColorRun,
  type Draft,
  type NamedDraft,
} from "./types";

// The weave library (docs/BRANCH_AI_PLAN.md §4.3, line 120: "plain, 2/1 and 2/2 twill, 3/1
// twill, 5-end and 8-end satin, basket, basic dobby"; docs/SCREENS.md, line 189, "all eight
// weaves"). Five come exactly from the mockup's script (WeaveStudio.dc.html:105-111), the
// other three are added for the plan:
//
// | Weave        | Shafts, treadles | Tie-up (shafts lifted per treadle, 0-based) | Treadling    |
// |--------------|------------------|---------------------------------------------|--------------|
// | Plain        | 4, 2  (mockup)   | [0,2] [1,3]                                 | j % 2        |
// | 2/1 twill    | 3, 3  (plan)     | [0,1] [1,2] [0,2]                           | j % 3        |
// | 2/2 twill    | 4, 4  (mockup)   | [0,1] [1,2] [2,3] [0,3]                     | j % 4        |
// | 3/1 twill    | 4, 4  (mockup)   | [0,1,2] [1,2,3] [0,2,3] [0,1,3]             | j % 4        |
// | Basket 2/2   | 4, 2  (mockup)   | [0,1] [2,3]                                 | (j / 2) % 2  |
// | 5-end satin  | 5, 5  (mockup)   | [0] [2] [4] [1] [3]   (move 2)              | j % 5        |
// | 8-end satin  | 8, 8  (plan)     | [0] [3] [6] [1] [4] [7] [2] [5]  (move 3)   | j % 8        |
// | Basic dobby  | 8, 8  (plan)     | 2/1/1/1/1/2 twill: treadle t lifts t, t+1,  | point, 14    |
// |              |                  | t+3, t+5 (mod 8)                            |              |
//
// All are threaded on a straight draw (end i on shaft i % shafts, line 117) except the dobby,
// a small diamond on a point draw treadled as drawn in. The satins lift one shaft per pick,
// as the mockup's does, so the face shows mostly weft. Floats: plain 1, the twills and basket
// 2 or 3, the dobby 3, 5-end satin 4, 8-end satin 7 (at the limit, so still fine).
//
// Difference from the mockup: it always draws 24 ends and 24 picks, which cuts the 5-end
// satin mid-repeat, and its float check joins end 24 to end 1, reading 8 (a warning) for a
// weave whose floats are 4. The float check here reads the repeat instead (floats.ts), so any
// size reads 4; presets also round the size to whole repeats so the drawdown shows complete
// ones (25 for the 5-end satin, 28 for the dobby, 24 for the rest).

export type PresetId = "plain" | "twill21" | "twill22" | "twill31" | "basket" | "satin5" | "satin8" | "dobby";

export interface WeavePreset {
  id: PresetId;
  /** "2/2 twill" */
  name: string;
  /** "4 shafts, 4 treadles" */
  meta: string;
  shafts: number;
  treadles: number;
  /** Shafts lifted by each treadle (rising shed, 0-based). */
  tieup: number[][];
  /** The threading for a given number of ends. */
  threading: (ends: number) => number[];
  /** The treadle for pick j (0-based). */
  treadleAt: (pick: number) => number;
  /** Ends and picks in one repeat of the threading and the treadling. */
  repeat: { ends: number; picks: number };
}

const lifts = (treadles: number, shafts: number, offsets: number[]) =>
  Array.from({ length: treadles }, (_, t) => offsets.map((d) => (t + d) % shafts).sort((a, b) => a - b));

function preset(
  id: PresetId,
  name: string,
  shafts: number,
  tieup: number[][],
  treadleAt: (pick: number) => number,
  repeatPicks: number,
  draw: "straight" | "point" = "straight",
): WeavePreset {
  return {
    id,
    name,
    meta: loomLabel(shafts, tieup.length),
    shafts,
    treadles: tieup.length,
    tieup,
    threading: (ends) => (draw === "point" ? pointDraw(ends, shafts) : straightDraw(ends, shafts)),
    treadleAt,
    repeat: { ends: draw === "point" ? 2 * shafts - 2 : shafts, picks: repeatPicks },
  };
}

/** The library, in the order the left pane lists it (the mockup's order, plan weaves added). */
export const WEAVE_PRESETS: readonly WeavePreset[] = [
  preset("plain", "Plain weave", 4, [[0, 2], [1, 3]], (j) => j % 2, 2),
  preset("twill21", "2/1 twill", 3, lifts(3, 3, [0, 1]), (j) => j % 3, 3),
  preset("twill22", "2/2 twill", 4, lifts(4, 4, [0, 1]), (j) => j % 4, 4),
  preset("twill31", "3/1 twill", 4, lifts(4, 4, [0, 1, 2]), (j) => j % 4, 4),
  preset("basket", "Basket 2/2", 4, [[0, 1], [2, 3]], (j) => Math.floor(j / 2) % 2, 4),
  preset("satin5", "5-end satin", 5, [[0], [2], [4], [1], [3]], (j) => j % 5, 5),
  preset("satin8", "8-end satin", 8, [[0], [3], [6], [1], [4], [7], [2], [5]], (j) => j % 8, 8),
  preset("dobby", "Basic dobby", 8, lifts(8, 8, [0, 1, 3, 5]), (j) => pointAt(j, 8), 14, "point"),
];

/** The mockup opens on the 2/2 twill (WeaveStudio.dc.html:103). */
export const DEFAULT_PRESET_ID: PresetId = "twill22";

/** The mockup's warp: indigo with a madder stripe on ends 7 and 8 of every 8 (line 114). */
export const MOCKUP_WARP: readonly ColorRun[] = [
  { hex: INDIGO, count: 6 },
  { hex: MADDER, count: 2 },
];
/** The mockup's warp with "Madder stripe in the warp" unchecked (line 114). */
export const PLAIN_WARP: readonly ColorRun[] = [{ hex: INDIGO, count: 1 }];
/** The mockup's weft (line 115). */
export const MOCKUP_WEFT: readonly ColorRun[] = [{ hex: KORA, count: 1 }];

/** The preset with this id, or undefined. */
export function presetById(id: string): WeavePreset | undefined {
  return WEAVE_PRESETS.find((p) => p.id === id);
}

/**
 * The nearest whole number of repeats to `wanted` threads, halves rounding up: at least one
 * repeat, and no more repeats than fit in `max` (one repeat if even that does not fit).
 * 24 threads of a 5-end repeat → 25; 24 of 14 → 28; 400 of 14 → 392.
 */
export function fitToRepeat(wanted: number, repeat: number, max: number): number {
  const most = Math.max(1, Math.floor(max / repeat));
  const count = clampInt(wanted / repeat, 1, most);
  return count * repeat;
}

function structureOf(p: WeavePreset, ends: number, picks: number) {
  const e = fitToRepeat(ends, p.repeat.ends, WEAVE_LIMITS.maxEnds);
  const k = fitToRepeat(picks, p.repeat.picks, WEAVE_LIMITS.maxPicks);
  return {
    shafts: p.shafts,
    treadles: p.treadles,
    threading: p.threading(e) as (number | null)[],
    tieup: p.tieup.map((t) => t.slice()),
    treadling: Array.from({ length: k }, (_, j) => p.treadleAt(j)) as (number | null)[],
  };
}

function requirePreset(id: PresetId): WeavePreset {
  const p = presetById(id);
  if (!p) throw new RangeError(`There is no weave called "${id}" in the library.`);
  return p;
}

/**
 * A new draft from the library. Size defaults to the mockup's 24 x 24, rounded to whole
 * repeats; colors and densities default to the mockup's (indigo with a madder stripe, kora
 * weft, 40 EPI, 36 PPI). The name is the weave's name.
 */
export function presetDraft(
  id: PresetId,
  options: Partial<Pick<Draft, "warp_colors" | "weft_colors" | "epi" | "ppi">> & {
    ends?: number;
    picks?: number;
  } = {},
): NamedDraft {
  const p = requirePreset(id);
  return {
    name: p.name,
    ...structureOf(p, options.ends ?? 24, options.picks ?? 24),
    warp_colors: (options.warp_colors ?? MOCKUP_WARP).map((run) => ({ ...run })),
    weft_colors: (options.weft_colors ?? MOCKUP_WEFT).map((run) => ({ ...run })),
    epi: options.epi ?? DEFAULT_EPI,
    ppi: options.ppi ?? DEFAULT_PPI,
  };
}

/** The draft the studio opens with: the mockup's first state (2/2 twill, madder stripe on). */
export function defaultDraft(): NamedDraft {
  return presetDraft(DEFAULT_PRESET_ID);
}

/**
 * Picking a weave in the library for a draft already open: replaces shafts, treadles,
 * threading, tie-up and treadling, and keeps its colors, densities, name and other fields.
 * The draft's size is kept, rounded to whole repeats of the new weave.
 */
export function applyPreset<T extends Draft>(draft: T, id: PresetId): T {
  const p = requirePreset(id);
  return { ...draft, ...structureOf(p, draft.threading.length, draft.treadling.length) };
}

/**
 * The library weave this draft is exactly (same shafts, tie-up, threading and treadling at any
 * size), so the library can mark it as picked; null once the student has changed a cell.
 */
export function matchPreset(draft: Draft): PresetId | null {
  for (const p of WEAVE_PRESETS) {
    if (p.shafts !== draft.shafts || p.treadles !== draft.treadles) continue;
    const sameTieup = p.tieup.every(
      (lifts, t) => lifts.length === draft.tieup[t]?.length && lifts.every((s, k) => draft.tieup[t][k] === s),
    );
    if (!sameTieup) continue;
    const threading = p.threading(draft.threading.length);
    if (threading.some((s, i) => draft.threading[i] !== s)) continue;
    if (draft.treadling.some((t, j) => t !== p.treadleAt(j))) continue;
    return p.id;
  }
  return null;
}
