import type { Hex } from "../types";
import { colorAt } from "./colors";
import { INDIGO, KORA, type Draft } from "./types";

// The drawdown: the cloth a draft weaves, cell by cell (docs/BRANCH_AI_PLAN.md §4.3, line
// 117, "live drawdown"; ported from WeaveStudio.dc.html:124-136).
//
// Rising shed, as in the mockup: a treadle lifts the shafts tied to it, and an end threaded on
// a lifted shaft passes over that pick, so the cell shows the warp color (line 129,
// `up = tie[trd(j)].includes(thrOf(i))`, and line 131, `up ? warpColor(i) : weft`). An end
// on no shaft, or a pick with no treadle, never lifts.
//
// Orientation follows the mockup's grids: row j is pick j from the top, column i is end i
// from the left.

/** `[pick][end]`, true where the warp is on top (lifted). */
export type Drawdown = boolean[][];

type Structure = Pick<Draft, "threading" | "tieup" | "treadling">;

/** The shafts lifted on each treadle, as lookups. Treadles past the tie-up lift nothing. */
function liftTable(tieup: readonly number[][]): Set<number>[] {
  return tieup.map((lifts) => new Set(lifts));
}

/** True when end `end` is lifted on pick `pick` (both 0-based). */
export function isLifted(draft: Structure, end: number, pick: number): boolean {
  const shaft = draft.threading[end];
  const treadle = draft.treadling[pick];
  if (shaft === null || shaft === undefined || treadle === null || treadle === undefined) return false;
  return draft.tieup[treadle]?.includes(shaft) ?? false;
}

/** The whole drawdown: one row per pick, one cell per end. */
export function drawdown(draft: Structure): Drawdown {
  const lifts = liftTable(draft.tieup);
  return draft.treadling.map((treadle) => {
    const lifted = treadle === null ? undefined : lifts[treadle];
    return draft.threading.map((shaft) => shaft !== null && lifted !== undefined && lifted.has(shaft));
  });
}

/** The warp color of end `end` (the sequence repeats). */
export function warpColorAt(draft: Pick<Draft, "warp_colors">, end: number): Hex {
  return colorAt(draft.warp_colors, end, INDIGO);
}

/** The weft color of pick `pick` (the sequence repeats). */
export function weftColorAt(draft: Pick<Draft, "weft_colors">, pick: number): Hex {
  return colorAt(draft.weft_colors, pick, KORA);
}

/**
 * The drawdown in color, `[pick][end]`: the warp color where the warp is on top, the weft
 * color elsewhere (WeaveStudio.dc.html:131). Pass a drawdown already computed to skip
 * working it out again.
 */
export function drawdownColors(draft: Draft, cells: Drawdown = drawdown(draft)): Hex[][] {
  const warp = draft.threading.map((_, i) => warpColorAt(draft, i));
  return cells.map((row, j) => {
    const weft = weftColorAt(draft, j);
    return row.map((up, i) => (up ? warp[i] : weft));
  });
}
