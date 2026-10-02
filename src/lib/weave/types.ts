import type { Hex, Timestamp, UUID } from "../types";

// Types and limits for the Weave Draft Studio (docs/BRANCH_AI_PLAN.md §4.3, lines 116-123;
// docs/SCREENS.md §18, lines 253-258). A draft is the loom setup a weaver reads: which shaft
// each warp end is threaded on, which shafts each treadle lifts (the tie-up), and which treadle
// each pick uses. The record matches the `weave_drafts` table (docs/DATA_MODEL.md, lines
// 216-228; docs/BRANCH_AI_PLAN.md §8, line 273), keys snake_case like src/lib/types.ts.
//
// Choices the data model leaves open, made here:
// - Shafts and treadles are counted from 0 in the data, as in the mockup's script
//   (WeaveStudio.dc.html:117, `thrOf = i => i % S`). The UI and WIF files count from 1.
// - `null` in the threading is an end on no shaft; `null` in the treadling is a pick with no
//   treadle. A WIF file leaves their lines out, which the spec reads as 0 ("unused").
// - The tie-up is rising shed: each treadle lists the shafts it lifts, and a lifted end shows
//   on the face (WeaveStudio.dc.html:121 and 129).
// - Warp and weft colors are runs of a color and a count that repeat across the cloth, so a
//   stripe reads "6 indigo, 2 madder" (the mockup's stripe, WeaveStudio.dc.html:114).

/** One stretch of a color sequence: `count` threads of `hex`. */
export interface ColorRun {
  hex: Hex;
  count: number;
}

/** Everything the grids, the drawdown and the exports need. */
export interface Draft {
  /** 2 to 8 (v1 limit). */
  shafts: number;
  /** 2 to 10 (v1 limit). */
  treadles: number;
  /** One entry per warp end, left to right: the shaft it is threaded on (0-based), or null. */
  threading: (number | null)[];
  /** One entry per treadle: the shafts it lifts (0-based, ascending, no repeats). */
  tieup: number[][];
  /** One entry per pick, top to bottom: the treadle pressed (0-based), or null. */
  treadling: (number | null)[];
  /** Warp color sequence; repeats across the ends. */
  warp_colors: ColorRun[];
  /** Weft color sequence; repeats down the picks. */
  weft_colors: ColorRun[];
  /** Ends per inch. */
  epi: number;
  /** Picks per inch. */
  ppi: number;
}

/** A `weave_drafts` row. */
export interface WeaveDraft extends Draft {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  name: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** A draft with its name, as a preset or a WIF import gives it before it is saved. */
export interface NamedDraft extends Draft {
  name: string;
}

/**
 * v1 limits (docs/BRANCH_AI_PLAN.md §4.3, line 118: up to 8 shafts, 10 treadles, 400 x 400
 * drawdown). The minimums keep a draft weavable: one shaft or one treadle cannot make a
 * pattern. The density bounds are not in the plan; they only catch typing slips.
 */
export const WEAVE_LIMITS = {
  minShafts: 2,
  maxShafts: 8,
  minTreadles: 2,
  maxTreadles: 10,
  minEnds: 1,
  maxEnds: 400,
  minPicks: 1,
  maxPicks: 400,
  minDensity: 1,
  maxDensity: 500,
} as const;

/** Floats longer than this many threads get a warning (§4.3, line 121: "default > 7 threads"). */
export const DEFAULT_FLOAT_LIMIT = 7;

/** The mockup's EPI and PPI fields (WeaveStudio.dc.html:88-89). */
export const DEFAULT_EPI = 40;
export const DEFAULT_PPI = 36;

/** The mockup's colors (WeaveStudio.dc.html:114-115): indigo warp, madder stripe, kora weft. */
export const INDIGO: Hex = "#2E3A87";
export const MADDER: Hex = "#8E3328";
export const KORA: Hex = "#E6DCC8";
