"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { getStudioSession, toolStageOf } from "@/lib/data/toolkit-common";
import { weaveStudioHref } from "@/lib/data/weave";
import { sampleFromWeave, type SampleDraft } from "@/lib/samples";
import { createWeaveDraft, deleteWeaveDraft, updateWeaveDraft } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";
import { WEAVE_LIMITS } from "@/lib/weave";

// The Weave Draft Studio's saves (docs/SCREENS.md §18, "Saves to weave_drafts"; the plan's
// "Save draft", SCREENS.md "Rules for building from the v2 mockups"). Like every Studio action
// (src/app/studio/actions.ts) these are public endpoints: the input is checked for its shape
// here, and the edits (src/lib/store/edits-toolkit.ts) check the draft against the engine's
// limits (draftProblems) and the student's ownership, with sentences the studio shows in a
// toast. The studio keeps the draft in the browser; a save answers with the draft's id and
// address so a new draft gets its own link.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that draft was not valid." };

const Id = z.string().min(1).max(64);
// Whole numbers within generous bounds: the engine refuses what is outside the v1 limits
// with its own sentence ("Use 2 to 8 shafts."), which says more than a failed shape check.
const Int = z.number().int().min(-1).max(100_000);
const Run = z.object({ hex: z.string().max(16), count: Int });

const DraftInput = z.object({
  shafts: Int,
  treadles: Int,
  threading: z.array(Int.nullable()).max(WEAVE_LIMITS.maxEnds),
  tieup: z.array(z.array(Int).max(WEAVE_LIMITS.maxShafts)).max(WEAVE_LIMITS.maxTreadles),
  treadling: z.array(Int.nullable()).max(WEAVE_LIMITS.maxPicks),
  warp_colors: z.array(Run).min(1).max(WEAVE_LIMITS.maxEnds),
  weft_colors: z.array(Run).min(1).max(WEAVE_LIMITS.maxPicks),
  epi: Int,
  ppi: Int,
});

const SaveInput = z.object({
  /** The saved draft to update, or null for a new one. */
  draftId: Id.nullable(),
  projectId: Id,
  name: z.string().max(200),
  draft: DraftInput,
});

export interface SavedWeaveDraft {
  id: string;
  /** The studio on this draft. */
  href: string;
  updatedAt: string;
}

/** "Save draft": a new draft on the project, or the open one saved again. */
export async function saveWeaveDraft(input: z.input<typeof SaveInput>): Promise<ActionResult<SavedWeaveDraft>> {
  const parsed = SaveInput.safeParse(input);
  if (!parsed.success) return INVALID;
  const { draftId, projectId, name, draft } = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const saved = draftId
      ? updateWeaveDraft(t, owner, draftId, { ...draft, name }, ctx)
      : createWeaveDraft(t, owner, { ...draft, project_id: projectId, name }, ctx);
    return { id: saved.id, href: weaveStudioHref(saved.project_id, saved.id), updatedAt: saved.updated_at };
  });
}

/**
 * "Delete draft". Answers with a new draft on the draft's project: the studio then opens a
 * fresh draft from the library, so the deleted one never stays on screen.
 */
export async function removeWeaveDraft(draftId: string): Promise<ActionResult<{ href: string }>> {
  const id = Id.safeParse(draftId);
  if (!id.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    const removed = deleteWeaveDraft(t, owner, id.data, ctx);
    return { href: weaveStudioHref(removed.project_id, "new") };
  });
}

/**
 * "Log a woven sample of this draft" (the Sample Log's ?from=weave&draft=<id>): a woven sample
 * with the saved draft's name as its title and its density in the notes, in the draft's
 * project and the stage that offers the Sample Log. Reads only; the form saves it.
 */
export async function weaveSampleDraft(draftId: string): Promise<ActionResult<SampleDraft>> {
  const id = Id.safeParse(draftId);
  if (!id.success) return INVALID;
  const { t, owner } = await getStudioSession();
  const draft = t.weave_drafts.find((row) => row.id === id.data && row.owner_id === owner.id);
  if (!draft) return { ok: false, error: "That weave draft is not in your Studio." };
  const project = t.projects.find((row) => row.id === draft.project_id && row.owner_id === owner.id) ?? null;
  const sample = sampleFromWeave({
    name: draft.name,
    epi: draft.epi,
    ppi: draft.ppi,
    project_id: project?.id ?? null,
    stage: project ? (toolStageOf(t, project, "sample_log")?.key ?? null) : null,
  });
  return { ok: true, value: { ...sample, title: draft.name.trim() ? draft.name.trim().slice(0, 120) : null } };
}
