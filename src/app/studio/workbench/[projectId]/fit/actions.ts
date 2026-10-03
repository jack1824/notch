"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { MAX_FIT_CM, MAX_FIT_CODE, MAX_FIT_PHOTOS, MAX_FIT_POINTS, MAX_FIT_TEXT } from "@/lib/fit/log";
import type { FitMeasured } from "@/lib/fit/types";
import { createFitting, deleteFitting, setFitMeasured, updateFitting } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";

// The Fit Log's edits (docs/SCREENS.md §25): log a fitting of a look, change one, save what
// was measured at it, delete one.
// The engine's checks (validateFitting, run by the edits in src/lib/store/edits-toolkit.ts)
// give the sentences; the input is checked here first, since every export of a "use server"
// file is a public endpoint. Each answers with an ActionResult, never a throw.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);
// A little over the engine's limit, so a long note gets its own sentence from the edit.
const Notes = z.string().max(MAX_FIT_TEXT + 1000);

const FittingFields = z.object({
  fitted_on: z.string().max(10),
  // Front, side, back by place: a slot without a photo is null, so the later views keep theirs.
  photo_item_ids: z.array(Id.nullable()).max(MAX_FIT_PHOTOS + 3),
  issues: Notes,
  changes: Notes,
  next_steps: Notes,
});

const NewFitting = FittingFields.extend({ look_no: z.number().int().min(1).max(1000) });

export type FittingFormInput = z.input<typeof FittingFields>;

/** "Log fitting N": the look's next fitting. Returns the new fitting's id and number. */
export async function logFittingAction(
  projectId: string,
  input: FittingFormInput & { look_no: number },
): Promise<ActionResult<{ id: string; fitNo: number }>> {
  const parsed = z.object({ projectId: Id, input: NewFitting }).safeParse({ projectId, input });
  if (!parsed.success) return INVALID;
  const { input: data } = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const fitting = createFitting(t, owner, parsed.data.projectId, data, ctx);
    return { id: fitting.id, fitNo: fitting.fit_no };
  });
}

/** Saves a fitting's form: its date, photos and notes. */
export async function updateFittingAction(fittingId: string, input: FittingFormInput): Promise<ActionResult> {
  const parsed = z.object({ fittingId: Id, input: FittingFields }).safeParse({ fittingId, input });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    updateFitting(t, owner, parsed.data.fittingId, parsed.data.input, ctx);
    return null;
  });
}

const Measured = z
  .record(z.string().max(MAX_FIT_CODE), z.number().finite().min(0).max(MAX_FIT_CM))
  .refine((measured) => Object.keys(measured).length <= MAX_FIT_POINTS);

/**
 * What was measured on the toile at a fitting, point code to cm: every point the Fit Log holds
 * for it, replacing what was saved (the table autosaves as the student types).
 */
export async function saveFitMeasuredAction(fittingId: string, measured: FitMeasured): Promise<ActionResult> {
  const parsed = z.object({ fittingId: Id, measured: Measured }).safeParse({ fittingId, measured });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    setFitMeasured(t, owner, parsed.data.fittingId, parsed.data.measured, ctx);
    return null;
  });
}

export async function deleteFittingAction(fittingId: string): Promise<ActionResult> {
  const parsed = Id.safeParse(fittingId);
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    deleteFitting(t, owner, parsed.data, ctx);
    return null;
  });
}
