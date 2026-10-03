import { counted } from "../range/format";
import { listedLooks, renumberedLook } from "../range/looks";
import type { LookRenumbering } from "../range/types";
import type { DateString, UUID } from "../types";
import { PHOTO_VIEWS, type FitMeasured, type Fitting, type PhotoView } from "./types";

// The Fit Log's list of fittings (docs/BRANCH_AI_PLAN.md §5.6, lines 167-171; docs/SCREENS.md
// §25; FitLog.dc.html): fittings per look in order, the looks pane's counts ("2 fits",
// :35-40), the next fitting's number ("Log fitting 4", :30, :101), the pair the comparison
// opens on and the fits it offers ("Compare fit 1 with" Fit 2 or Fit 3, :45-49, :89, :102),
// issues and changes as numbered lines (:73-80), the photos by view, a new fitting, the checks
// before one is saved, and renumbering when the range plan's looks move.

/** The longest text each field keeps, and the most photos. Ours. */
export const MAX_FIT_TEXT = 2000;
export const MAX_FIT_PHOTOS = PHOTO_VIEWS.length;
/**
 * What a fitting's measurements keep, as the tech pack's own limits (saveTechPack): up to 60
 * points, codes of up to 4 characters, 0 to 1000 cm.
 */
export const MAX_FIT_POINTS = 60;
export const MAX_FIT_CODE = 4;
export const MAX_FIT_CM = 1000;

/** A look's fittings, fit 1 first. */
export function fittingsForLook(fittings: readonly Fitting[], lookNo: number): Fitting[] {
  return fittings.filter((fitting) => fitting.look_no === lookNo).sort((a, b) => a.fit_no - b.fit_no);
}

/**
 * The looks pane (FitLog.dc.html:33-41): every look from 1 to `lookCount` with its number of
 * fittings, and any higher look that has fittings (listedLooks). A `lookCount` that is not a
 * finite number counts as 0, so looks with fittings still show.
 */
export function fitCounts(fittings: readonly Fitting[], lookCount: number): { look_no: number; count: number }[] {
  return listedLooks(
    lookCount,
    fittings.map((fitting) => fitting.look_no),
  ).map((lookNo) => ({ look_no: lookNo, count: fittings.filter((fitting) => fitting.look_no === lookNo).length }));
}

/** "0 fits", "1 fit", "3 fits" (FitLog.dc.html:35-40). */
export function fitCountLabel(count: number): string {
  return counted(count, "fit", "fits");
}

/** "Fit 3" */
export function fitName(fitNo: number): string {
  return `Fit ${fitNo}`;
}

/** The number the look's next fitting gets: one after its highest, 1 for the first. */
export function nextFitNo(fittings: readonly Fitting[], lookNo: number): number {
  return fittingsForLook(fittings, lookNo).reduce((max, fitting) => Math.max(max, fitting.fit_no), 0) + 1;
}

/** "Log fitting 4" (FitLog.dc.html:30). */
export function logFittingLabel(fittings: readonly Fitting[], lookNo: number): string {
  return `Log fitting ${nextFitNo(fittings, lookNo)}`;
}

/**
 * The pair the comparison opens on: the look's first fitting against its latest
 * (FitLog.dc.html:89, fit 1 with fit 3). null with fewer than two fittings.
 */
export function defaultComparison(
  fittings: readonly Fitting[],
  lookNo: number,
): { before: Fitting; after: Fitting } | null {
  const own = fittingsForLook(fittings, lookNo);
  return own.length < 2 ? null : { before: own[0], after: own[own.length - 1] };
}

/** The fittings `baseFitNo` can be compared with: the look's others, in order (:45-49). */
export function comparisonChoices(fittings: readonly Fitting[], lookNo: number, baseFitNo: number): Fitting[] {
  return fittingsForLook(fittings, lookNo).filter((fitting) => fitting.fit_no !== baseFitNo);
}

/**
 * Issues or changes as separate lines, for the numbered list (FitLog.dc.html:73-80): one per
 * line, with bullets ("- ", "* ", a bullet sign) and numbers ("1. ", "2) ") the student typed
 * taken off, and blank lines dropped. A number or dash with no space after it is part of the
 * note ("1.5 cm forward", "-2 cm at the hem").
 */
export function splitNotes(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:•\s*|[-*]\s+|\d+[.)]\s+)/, "").trim())
    .filter((line) => line !== "");
}

/** The photos by view, from their order in photo_item_ids. */
export function fitPhotos(fitting: Pick<Fitting, "photo_item_ids">): Record<PhotoView, UUID | null> {
  return {
    front: fitting.photo_item_ids[0] ?? null,
    side: fitting.photo_item_ids[1] ?? null,
    back: fitting.photo_item_ids[2] ?? null,
  };
}

/** A new, empty fitting for a look, numbered after its last. */
export function newFitting(
  base: { id: UUID; project_id: UUID; look_no: number; fitted_on: DateString },
  fittings: readonly Fitting[],
): Fitting {
  return {
    ...base,
    fit_no: nextFitNo(fittings, base.look_no),
    photo_item_ids: [],
    issues: "",
    changes: "",
    next_steps: "",
    measured: {},
  };
}

/**
 * What was measured at a fitting, as it is saved: each point code (trimmed, up to
 * MAX_FIT_CODE characters) with its cm from 0 to MAX_FIT_CM, to a hundredth. Anything else
 * (a missing or non-numeric value, a code too long) is left out, the first of a repeated code
 * wins, and at most MAX_FIT_POINTS points are kept.
 */
export function cleanMeasured(raw: unknown): FitMeasured {
  const measured: FitMeasured = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return measured;
  let points = 0;
  for (const [key, value] of Object.entries(raw)) {
    const code = key.trim();
    if (points >= MAX_FIT_POINTS || code.length > MAX_FIT_CODE || Object.hasOwn(measured, code)) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_FIT_CM) continue;
    measured[code] = Math.round(value * 100) / 100;
    points += 1;
  }
  return measured;
}

// ---------------------------------------------------------------------------------------
// Before saving
// ---------------------------------------------------------------------------------------

/** What the form edits. */
export type FittingInput = Pick<
  Fitting,
  "look_no" | "fit_no" | "fitted_on" | "photo_item_ids" | "issues" | "changes" | "next_steps"
>;

export interface FittingProblem {
  field: keyof FittingInput;
  message: string;
}

/** A real calendar date as "2026-10-14". */
export function isDateString(value: unknown): value is DateString {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Every problem with a fitting before it is saved. `others` are the project's other
 * fittings (leave out the one being edited), so a look never has two of the same fit.
 * `lookCount` is the range plan's number of looks, or null without a plan.
 */
export function validateFitting(
  input: FittingInput,
  others: readonly Fitting[],
  lookCount: number | null,
): FittingProblem[] {
  const problems: FittingProblem[] = [];
  const lookOk = Number.isInteger(input.look_no) && input.look_no >= 1 && (lookCount === null || input.look_no <= lookCount);
  if (!lookOk) problems.push({ field: "look_no", message: "Pick a look from the range plan." });

  if (!Number.isInteger(input.fit_no) || input.fit_no < 1) {
    problems.push({ field: "fit_no", message: "Number the fitting from 1." });
  } else if (lookOk && others.some((other) => other.look_no === input.look_no && other.fit_no === input.fit_no)) {
    problems.push({
      field: "fit_no",
      message: `Look ${input.look_no} already has fit ${input.fit_no}. Log this one as fit ${nextFitNo(others, input.look_no)}.`,
    });
  }

  if (!isDateString(input.fitted_on)) problems.push({ field: "fitted_on", message: "Enter the date of the fitting." });

  if (!Array.isArray(input.photo_item_ids) || input.photo_item_ids.some((id) => id !== null && (typeof id !== "string" || id === ""))) {
    problems.push({ field: "photo_item_ids", message: "Add the photos again." });
  } else if (input.photo_item_ids.length > MAX_FIT_PHOTOS) {
    problems.push({ field: "photo_item_ids", message: "Add up to three photos: front, side and back." });
  }

  const texts = [
    ["issues", "issues"],
    ["changes", "changes"],
    ["next_steps", "next steps"],
  ] as const;
  for (const [field, label] of texts) {
    const value = input[field];
    if (typeof value !== "string") problems.push({ field, message: `Enter the ${label} as text.` });
    else if (value.length > MAX_FIT_TEXT) {
      problems.push({ field, message: `Shorten the ${label} to ${MAX_FIT_TEXT.toLocaleString("en-IN")} characters or fewer.` });
    }
  }
  return problems;
}

/**
 * Follows the range plan when looks are removed or moved (removeLook and moveLook in
 * src/lib/range): fittings move to their look's new number. A removed look's fittings are
 * returned apart, unchanged, so the screen can ask before they are deleted; a fitting log is
 * the student's record and is never dropped silently.
 */
export function renumberFittings(
  fittings: readonly Fitting[],
  renumbering: LookRenumbering,
): { fittings: Fitting[]; orphaned: Fitting[] } {
  const kept: Fitting[] = [];
  const orphaned: Fitting[] = [];
  for (const fitting of fittings) {
    const to = renumberedLook(fitting.look_no, renumbering);
    if (to === null) orphaned.push(fitting);
    else kept.push(to === fitting.look_no ? fitting : { ...fitting, look_no: to });
  }
  return { fittings: kept, orphaned };
}
