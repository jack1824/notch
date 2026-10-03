"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { craftStudyHref } from "@/lib/data/crafts";
import { createCraftDoc, deleteCraftDoc, setCraftDocInPortfolio, updateCraftDoc } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";

// The craft studies' saves (docs/SCREENS.md §19; docs/BRANCH_AI_PLAN.md §4.5). Public
// endpoints like every Studio action (src/app/studio/actions.ts): the input's shape is checked
// here, and the edits (src/lib/store/edits-toolkit.ts) do the rest. They keep text as the
// student wrote it, placeholders and all, refuse text over its limit with a sentence ("Shorten
// the region to 120 characters or fewer."), check every photo is the student's own and that
// the study is theirs. Only the student's own edits come through here, so consent is theirs
// to record; the Assistant's edits go through its own route and the inventions guard.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);
// Generous bounds: the edit refuses longer text with a sentence that names the field and
// its limit, which says more than a failed shape check.
const Line = z.string().max(2_000);
const Text = z.string().max(40_000);
const Day = z.string().max(20).nullable();

const Artisan = z.object({ name: Line, role: Line, consent: z.boolean(), credit_as: Line });
const Step = z.object({ title: Line, notes: Text, photo_item_ids: z.array(Id).max(100) });
const Motif = z.object({ item_id: Id.nullable(), name: Line, meaning_as_told: Text });

const Patch = z
  .object({
    craft: Line,
    region: Line,
    cluster: Line,
    visited_on: Day,
    artisans: z.array(Artisan).max(200),
    tools: Text,
    steps: z.array(Step).max(200),
    motifs: z.array(Motif).max(200),
    interventions: Text,
  })
  .partial();

const NewStudy = z.object({
  projectId: Id,
  craft: Line.optional(),
  region: Line.optional(),
  cluster: Line.optional(),
  visitedOn: Day.optional(),
});

/** "Start a craft study": a new, empty study on the project. Answers with its page. */
export async function createCraftStudy(
  input: z.input<typeof NewStudy>,
): Promise<ActionResult<{ id: string; href: string }>> {
  const parsed = NewStudy.safeParse(input);
  if (!parsed.success) return INVALID;
  const { projectId, craft, region, cluster, visitedOn } = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const doc = createCraftDoc(
      t,
      owner,
      { project_id: projectId, craft, region, cluster, visited_on: visitedOn ?? null },
      ctx,
    );
    return { id: doc.id, href: craftStudyHref(doc.id) };
  });
}

/** Saves the fields the study's page changed (the page sends whole lists: artisans, steps, motifs). */
export async function saveCraftStudy(id: string, patch: z.input<typeof Patch>): Promise<ActionResult> {
  const parsed = z.object({ id: Id, patch: Patch }).safeParse({ id, patch });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    updateCraftDoc(t, owner, parsed.data.id, parsed.data.patch, ctx);
    return null;
  });
}

/** "Delete this study". */
export async function removeCraftStudy(id: string): Promise<ActionResult> {
  const parsed = Id.safeParse(id);
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    deleteCraftDoc(t, owner, parsed.data, ctx);
    return null;
  });
}

/** "Add to my portfolio page" (true) or "Take off my portfolio page" (false). */
export async function setCraftStudyInPortfolio(id: string, added: boolean): Promise<ActionResult> {
  const parsed = z.object({ id: Id, added: z.boolean() }).safeParse({ id, added });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    setCraftDocInPortfolio(t, owner, parsed.data.id, parsed.data.added, ctx);
    return null;
  });
}
