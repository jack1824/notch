"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { RECIPE_UNITS, TECHNIQUES } from "@/lib/samples";
import type { RecipeUnit, SampleDraft, SampleTechnique } from "@/lib/samples";
import { createSample, deleteSample as deleteSampleRow, MAX_SAMPLE_TITLE, SAMPLE_LIMITS, updateSample } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";

// The Sample Log's saves (docs/SCREENS.md §17, SampleLog.dc.html "Log a sample"). The form
// sends the whole sample; the store's edits run the engine's clean-up and checks
// (src/lib/samples, cleanSampleDraft and sampleIssues) and check that the project, stage and
// photos are the student's own. Text over a field's limit is refused here, never cut: the
// form stops typing at the same limits (SAMPLE_FIELD_LIMITS in the form). Photos are uploaded
// first with uploadImage (src/app/studio/actions.ts), which saves them to the Swatchbook too.

const INVALID: ActionResult<never> = {
  ok: false,
  error: "Something in that sample was not valid.",
};

const Id = z.string().min(1).max(64);
const Line = (max: number) => z.string().max(max).nullable();
const Measure = z.number().finite().nullable();

const RecipeRow = z.object({
  step: z.string().max(60),
  ingredient: Line(80),
  amount: Measure,
  unit: z.enum(RECIPE_UNITS as [RecipeUnit, ...RecipeUnit[]]).nullable(),
  temp_c: Measure,
  minutes: Measure,
});

const Draft = z.object({
  /** Left out: the sample keeps its title. */
  title: Line(MAX_SAMPLE_TITLE).optional(),
  project_id: Id.nullable(),
  stage: z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .nullable(),
  photo_item_ids: z.array(Id).max(SAMPLE_LIMITS.photos),
  technique: z.enum(TECHNIQUES as [SampleTechnique, ...SampleTechnique[]]),
  fibre: Line(SAMPLE_LIMITS.short),
  yarn_count: Line(40),
  gsm: Measure,
  dye: Line(SAMPLE_LIMITS.short),
  recipe: z.array(RecipeRow).max(SAMPLE_LIMITS.recipe),
  mordant: Line(SAMPLE_LIMITS.short),
  wash_test: Line(SAMPLE_LIMITS.long),
  notes: Line(SAMPLE_LIMITS.long),
  tags: z.array(z.string().max(40)).max(SAMPLE_LIMITS.tags),
});

function parseDraft(draft: unknown): SampleDraft | null {
  const result = Draft.safeParse(draft);
  return result.success ? result.data : null;
}

/** "Log a sample": returns the new sample's id. */
export async function logSample(draft: SampleDraft): Promise<ActionResult<{ id: string }>> {
  const data = parseDraft(draft);
  if (!data) return INVALID;
  return editAsStudent((t, owner, ctx) => ({
    id: createSample(t, owner, data, ctx).id,
  }));
}

/** Saves a sample's form again, whole. */
export async function saveSample(sampleId: string, draft: SampleDraft): Promise<ActionResult> {
  const id = Id.safeParse(sampleId);
  const data = parseDraft(draft);
  if (!id.success || !data) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    updateSample(t, owner, id.data, data, ctx);
    return null;
  });
}

/** Deletes a sample. Its photos stay in the Swatchbook. */
export async function deleteSample(sampleId: string): Promise<ActionResult> {
  const id = Id.safeParse(sampleId);
  if (!id.success) return INVALID;
  return editAsStudent((t, owner) => {
    deleteSampleRow(t, owner, id.data);
    return null;
  });
}
