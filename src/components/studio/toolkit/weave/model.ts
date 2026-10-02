import { applyPreset, draftSize, matchPreset, presetById, wifFileName, type Draft, type PresetId } from "@/lib/weave";

// The Weave Draft Studio's editor state, kept apart from React so it can be tested: the draft
// with its name, the undo history, picking a weave from the library, the editor's zoom steps
// and the small sums the panes show (the cloth's size, the export file names, the cells of a
// float to outline). Every change to the weave itself goes through the engine (src/lib/weave).

/** The draft as the studio edits it: the weave and its name. */
export type WorkingDraft = Draft & { name: string };

/** Only what a save sends, in a fixed order, to tell whether anything changed since. */
export function snapshotOf(draft: WorkingDraft): string {
  const { name, shafts, treadles, threading, tieup, treadling, warp_colors, weft_colors, epi, ppi } = draft;
  return JSON.stringify([
    name.trim(),
    shafts,
    treadles,
    threading,
    tieup,
    treadling,
    warp_colors,
    weft_colors,
    epi,
    ppi,
  ]);
}

/** Only the draft's own fields, as the actions and the engine take them. */
export function draftOf(draft: WorkingDraft): Draft {
  const { shafts, treadles, threading, tieup, treadling, warp_colors, weft_colors, epi, ppi } = draft;
  return { shafts, treadles, threading, tieup, treadling, warp_colors, weft_colors, epi, ppi };
}

/**
 * Picking a weave in the library (WeaveStudio.dc.html:39-43): the engine replaces the loom
 * and keeps the colors, densities and size. A name the student has not changed (empty, or
 * still the name of the weave it was) follows the new weave; their own name stays.
 */
export function pickPreset(draft: WorkingDraft, id: PresetId): WorkingDraft {
  const next = applyPreset(draft, id);
  const was = matchPreset(draft);
  const untouched = draft.name.trim() === "" || (was !== null && draft.name === presetById(was)?.name);
  return untouched ? { ...next, name: presetById(id)?.name ?? next.name } : next;
}

// ---------------------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------------------

/** How many steps back "Undo" goes. */
export const HISTORY_LIMIT = 60;

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}

/** A new state: the old one can be undone, and nothing is left to redo. Same value, same history. */
export function record<T>(history: History<T>, next: T): History<T> {
  if (next === history.present) return history;
  return { past: [...history.past, history.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...rest] = history.future;
  if (next === undefined) return history;
  return { past: [...history.past, history.present].slice(-HISTORY_LIMIT), present: next, future: rest };
}

// ---------------------------------------------------------------------------------------
// The editor's zoom and the panes' figures
// ---------------------------------------------------------------------------------------

/** Cell sizes the zoom steps through, in px. 13 is the mockup's (WeaveStudio.dc.html:116). */
export const CELL_SIZES = [8, 10, 13, 16, 20, 24] as const;
export const MOCKUP_CELL = 13;
/** On touch screens cells start larger, so a finger can hit one. */
export const TOUCH_CELL = 20;

/** The next zoom step in or out (`direction` 1 or -1), staying within the steps. */
export function zoomStep(cell: number, direction: 1 | -1): number {
  const index = CELL_SIZES.findIndex((size) => size >= cell);
  const at = index < 0 ? CELL_SIZES.length - 1 : index;
  const exact = CELL_SIZES[at] === cell;
  const next = direction > 0 ? (exact ? at + 1 : at) : at - 1;
  return CELL_SIZES[Math.min(CELL_SIZES.length - 1, Math.max(0, next))];
}

const CM_PER_INCH = 2.54;

/** One decimal, without a trailing ".0": 1.5, 2. */
function oneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** The woven size of the drawn draft at its EPI and PPI: "1.5 x 1.7 cm". */
export function wovenSize(draft: Pick<Draft, "threading" | "treadling" | "epi" | "ppi">): string {
  const { ends, picks } = draftSize(draft);
  return `${oneDecimal((ends / draft.epi) * CM_PER_INCH)} x ${oneDecimal((picks / draft.ppi) * CM_PER_INCH)} cm`;
}

/** The export file names: "kora-2-2-twill-drawdown.png", "kora-2-2-twill-full-draft.png". */
export function pngFileName(name: string, kind: "drawdown" | "full"): string {
  const base = wifFileName(name).replace(/\.wif$/, "");
  return `${base}-${kind === "full" ? "full-draft" : "drawdown"}.png`;
}

/**
 * The fabric preview's size on screen: the drawdown scaled to fit `box` px (the mockup's
 * 280px preview, WeaveStudio.dc.html:80), never stretched.
 */
export function previewSize(ends: number, picks: number, box = 280): { width: number; height: number } {
  if (ends <= 0 || picks <= 0) return { width: box, height: 0 };
  const scale = box / Math.max(ends, picks);
  return { width: Math.round(ends * scale), height: Math.round(picks * scale) };
}

export interface CellRect {
  /** First end and pick covered, 0-based. */
  end: number;
  pick: number;
  ends: number;
  picks: number;
}

/**
 * The cells of a float (the engine's floatCells, as [end, pick] pairs) as rectangles to
 * outline on the drawdown: one per unbroken run, so a float that continues from the top of
 * its repeat is drawn in two pieces.
 */
export function cellRuns(cells: readonly (readonly [number, number])[]): CellRect[] {
  const rects: CellRect[] = [];
  for (const [end, pick] of cells) {
    const last = rects.at(-1);
    if (last && last.ends === 1 && last.end === end && last.pick + last.picks === pick) last.picks += 1;
    else if (last && last.picks === 1 && last.pick === pick && last.end + last.ends === end) last.ends += 1;
    else rects.push({ end, pick, ends: 1, picks: 1 });
  }
  return rects;
}
