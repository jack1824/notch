import { shortestPeriod } from "./colors";
import type { Drawdown } from "./drawdown";
import { DEFAULT_FLOAT_LIMIT } from "./types";

// Float lengths and the float warning (docs/BRANCH_AI_PLAN.md §4.3, line 121: "Float-length
// warning (configurable, default > 7 threads)"; ported from WeaveStudio.dc.html:137-141 and
// 149-150).
//
// A float is a thread passing over or under several crossing threads in a row. In the
// drawdown that is a run of equal cells: down a column, a warp float (on the face where the
// warp is on top, on the back where it is under); along a row, a weft float (on the face where
// the weft is on top). Plain weave's longest float is 1.
//
// The check reads the cloth woven by repeating the draft, so runs wrap around: past the last
// pick of a repeat comes the first again, and past the last end the first. The repeat is the
// drawdown's shortest one in each direction (`drawdownRepeat`), so a draft whose ends or picks
// stop partway through a repeat (20 ends of an 8-end satin, as the ends stepper can make) is
// read as the weave it shows. Joining its drawn edges instead would put end 20 next to end 1
// and invent floats the cloth does not have. A draft that does not repeat inside itself is its
// own repeat, and its edges join, as in the mockup. Other modes: `wrap: true` joins the drawn
// edges whatever the size, as the mockup's script does (lines 138-139); `wrap: false` measures
// the drawdown as a finished piece.
//
// Differences from the mockup's script, kept on purpose:
// - The mockup only counts runs of two or more, so plain weave reads "0 threads"; here it
//   reads 1.
// - The mockup joins the drawn edges, so its 24-end 5-end satin reads 8 (a warning); here it
//   reads 4, the satin's real float. `wrap: true` gives the mockup's 8.
// - The mockup caps every float at 24, its draft size. Here a thread that never interlaces is
//   flagged `unbound`, with its own title and message, and its float is as long as the draft.

export type FloatSystem = "warp" | "weft";
export type FloatSide = "face" | "back";

/**
 * How runs continue past an edge: "repeat" (the default) around the drawdown's shortest
 * repeat, `true` around the drawn edges (the mockup), `false` not at all (a finished piece).
 */
export type FloatWrap = "repeat" | boolean;

export interface Float {
  system: FloatSystem;
  /** Which side of the cloth the floating thread lies on. */
  side: FloatSide;
  /** The floating thread, 0-based: an end for a warp float, a pick for a weft float. */
  thread: number;
  /** The first thread it passes, 0-based: a pick for a warp float, an end for a weft float. */
  start: number;
  /** How many threads it passes over or under. */
  length: number;
  /** True when the thread never interlaces; `length` is then the whole draft. */
  unbound: boolean;
  /**
   * The threads it was measured around (picks for a warp float, ends for a weft float): the
   * repeat, or the drawn size when it does not wrap. `floatCells` wraps with it.
   */
  repeat: number;
}

export interface FloatCheck {
  /** The longest warp float, or null for an empty drawdown. */
  warp: Float | null;
  /** The longest weft float, or null for an empty drawdown. */
  weft: Float | null;
  /**
   * The float the title and message are about, to highlight with `floatCells`: a thread that
   * never interlaces when there is one, otherwise the longer of `warp` and `weft` (the warp
   * one on a tie). Null for an empty drawdown.
   */
  worst: Float | null;
  /** The longest float in threads, 0 for an empty drawdown. */
  longest: number;
  limit: number;
  /** True when the longest float is within the limit and every thread interlaces. */
  ok: boolean;
  /** "ok" shows the success color, "warning" the warning color (WeaveStudio.dc.html:149). */
  level: "ok" | "warning";
  /** "Longest float: 3 threads" (WeaveStudio.dc.html:93), or "End 5 never crosses the weft". */
  title: string;
  /** What it means and what to do (WeaveStudio.dc.html:150). */
  message: string;
}

interface Run {
  value: boolean;
  start: number;
  length: number;
  unbound: boolean;
}

const key = (values: readonly boolean[]) => values.map((up) => (up ? "1" : "0")).join("");

/**
 * The drawdown's shortest repeat: how many ends before the columns repeat, and how many picks
 * before the rows repeat. The last repeat may be cut short, so 26 ends of a 2/2 twill give 4.
 * A drawdown that does not repeat inside itself gives its own size; an empty one 0 x 0.
 */
export function drawdownRepeat(cells: Drawdown): { ends: number; picks: number } {
  const picks = cells.length;
  const ends = picks > 0 ? cells[0].length : 0;
  if (ends === 0) return { ends: 0, picks: 0 };
  return {
    ends: shortestPeriod(Array.from({ length: ends }, (_, i) => key(cells.map((row) => row[i])))),
    picks: shortestPeriod(cells.map(key)),
  };
}

/**
 * The longest run of equal values; the earliest start wins a tie. With `around`, runs wrap
 * within the first `around` values, which must repeat through the rest; with null they stop
 * at the ends.
 */
function longestRun(values: readonly boolean[], around: number | null): Run | null {
  const n = values.length;
  if (n === 0) return null;
  if (values.every((value) => value === values[0])) {
    return { value: values[0], start: 0, length: n, unbound: true };
  }
  const size = around ?? n;
  // With wrapping, begin where a run begins so no run is split across the join.
  let origin = 0;
  if (around !== null) while (origin < size && values[origin] === values[(origin - 1 + size) % size]) origin++;
  if (origin === size) origin = 0;

  let best: Run | null = null;
  let runStart = origin;
  let runLength = 0;
  const offer = (start: number, length: number) => {
    if (!best || length > best.length || (length === best.length && start < best.start)) {
      best = { value: values[start], start, length, unbound: false };
    }
  };
  for (let k = 0; k < size; k++) {
    const i = (origin + k) % size;
    if (runLength > 0 && values[i] !== values[runStart]) {
      offer(runStart, runLength);
      runStart = i;
      runLength = 0;
    }
    runLength++;
  }
  offer(runStart, runLength);
  return best;
}

function better(a: Float | null, b: Float): Float {
  if (!a) return b;
  if (b.length !== a.length) return b.length > a.length ? b : a;
  return b.thread < a.thread || (b.thread === a.thread && b.start < a.start) ? b : a;
}

/**
 * The longest warp float (down the columns) and weft float (along the rows) of a drawdown.
 * Ties go to the lowest thread, then the earliest start. See the header for `wrap`.
 */
export function longestFloats(cells: Drawdown, options: { wrap?: FloatWrap } = {}): {
  warp: Float | null;
  weft: Float | null;
} {
  const wrap = options.wrap ?? "repeat";
  const picks = cells.length;
  const ends = picks > 0 ? cells[0].length : 0;
  let warp: Float | null = null;
  let weft: Float | null = null;
  if (ends === 0) return { warp, weft };

  const repeat = wrap === "repeat" ? drawdownRepeat(cells) : { ends, picks };
  const around = (size: number) => (wrap === false ? null : size);

  for (let i = 0; i < ends; i++) {
    const run = longestRun(
      cells.map((row) => row[i]),
      around(repeat.picks),
    );
    if (run) {
      warp = better(warp, {
        system: "warp",
        side: run.value ? "face" : "back",
        thread: i,
        start: run.start,
        length: run.length,
        unbound: run.unbound,
        repeat: repeat.picks,
      });
    }
  }
  for (let j = 0; j < picks; j++) {
    const run = longestRun(cells[j], around(repeat.ends));
    if (run) {
      weft = better(weft, {
        system: "weft",
        // A lifted cell has the warp on top, so the weft floats underneath.
        side: run.value ? "back" : "face",
        thread: j,
        start: run.start,
        length: run.length,
        unbound: run.unbound,
        repeat: repeat.ends,
      });
    }
  }
  return { warp, weft };
}

const threads = (n: number) => `${n} thread${n === 1 ? "" : "s"}`;

function unboundTitle(float: Float): string {
  return float.system === "warp"
    ? `End ${float.thread + 1} never crosses the weft`
    : `Pick ${float.thread + 1} never crosses the warp`;
}

function unboundMessage(float: Float): string {
  return float.system === "warp"
    ? "This end would hang loose in the cloth. Thread it on a shaft that lifts on some picks and not on others."
    : "This pick would lie loose in the cloth. Give it a treadle that lifts some shafts but not all.";
}

/**
 * The float warning shown under the fabric preview (WeaveStudio.dc.html:91-94): the longest
 * float, whether it is within the limit (default 7, §4.3), and what to do when it is not.
 * A float exactly at the limit is fine; one thread more warns. A thread that never interlaces
 * comes first: the title names it, and `worst` is its float.
 */
export function checkFloats(
  cells: Drawdown,
  options: { limit?: number; wrap?: FloatWrap } = {},
): FloatCheck {
  const limit = options.limit ?? DEFAULT_FLOAT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`The float limit must be a whole number of threads, 1 or more, got ${limit}.`);
  }
  const { warp, weft } = longestFloats(cells, { wrap: options.wrap });
  if (!warp || !weft) {
    return {
      warp,
      weft,
      worst: null,
      longest: 0,
      limit,
      ok: true,
      level: "ok",
      title: "No floats yet",
      message: "Add ends and picks to see the longest float.",
    };
  }
  const longer = (a: Float, b: Float) => (b.length > a.length ? b : a);
  const loose = [warp, weft].filter((float) => float.unbound);
  const unbound = loose.length > 0 ? loose.reduce(longer) : null;
  const worst = unbound ?? longer(warp, weft);
  const longest = Math.max(warp.length, weft.length);
  const ok = !unbound && longest <= limit;
  let message: string;
  if (unbound) message = unboundMessage(unbound);
  else if (ok) message = `Within the ${limit}-thread limit, so the cloth will hold together well.`;
  else message = `Longer than ${threads(limit)}. Floats this long can snag; consider a tie-down.`;
  return {
    warp,
    weft,
    worst,
    longest,
    limit,
    ok,
    level: ok ? "ok" : "warning",
    title: unbound ? unboundTitle(unbound) : `Longest float: ${threads(longest)}`,
    message,
  };
}

/**
 * The cells a float covers, as [end, pick] pairs, for highlighting it on the drawdown.
 * `ends` and `picks` are the drawdown's size. A float runs on past its start while it fits;
 * past the drawn edge it continues from the start of its repeat, which holds the same cells.
 */
export function floatCells(float: Float, ends: number, picks: number): [number, number][] {
  const size = float.system === "warp" ? picks : ends;
  return Array.from({ length: float.length }, (_, k) => {
    const at = float.start + k < size ? float.start + k : (float.start + k) % float.repeat;
    return float.system === "warp" ? ([float.thread, at] as [number, number]) : ([at, float.thread] as [number, number]);
  });
}
