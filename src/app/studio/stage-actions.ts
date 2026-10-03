"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import * as stages from "@/lib/store/edits-stages";
import { editAsStudent as edit } from "@/lib/store/student";
import { syncPortfolioProjects } from "@/lib/store/portfolio-files";

// Editing a project's stages (round 3, M6 and N1): add, rename, skip or bring back, move and
// remove stages, and the "Still needed" list. Each checks its input (every export of a "use
// server" file is a public endpoint), runs one pure edit from src/lib/store/edits-stages.ts as
// the signed-in student (editAsStudent, which refreshes every page) and answers with an
// ActionResult. Never await one inside a transition.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);
const StageKey = z.string().regex(/^[a-z0-9_]{1,40}$/);
const Label = z.string().max(200);

function parse<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> | null {
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
}

/** "Add a stage": after `after` (null: just before the final stage). Returns the new stage's key. */
export async function addStage(projectId: string, label: string, after: string | null = null): Promise<ActionResult<{ key: string; position: number }>> {
  const data = parse(z.object({ projectId: Id, label: Label, after: StageKey.nullable() }), { projectId, label, after });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    const stage = stages.addStage(t, owner, data.projectId, { label: data.label, after: data.after }, ctx);
    return { key: stage.stage, position: stage.position };
  });
}

/** Renames a stage; its key, links and chapter anchor stay. */
export async function renameStage(projectId: string, stage: string, label: string): Promise<ActionResult> {
  const data = parse(z.object({ projectId: Id, stage: StageKey, label: Label }), { projectId, stage, label });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    stages.renameStage(t, owner, data.projectId, data.stage, data.label, ctx);
    return null;
  });
}

/** "Skip this stage" (true) or "Bring this stage back" (false). Not for the brief or the final stage. */
export async function skipStage(projectId: string, stage: string, skipped: boolean): Promise<ActionResult> {
  const data = parse(z.object({ projectId: Id, stage: StageKey, skipped: z.boolean() }), { projectId, stage, skipped });
  if (!data) return INVALID;
  const result = await edit((t, owner, ctx) => {
    stages.setStageSkipped(t, owner, data.projectId, data.stage, data.skipped, ctx);
    return null;
  });
  // A skipped stage leaves the portfolio page, and its pictures with it.
  if (result.ok) await syncPortfolioProjects([data.projectId]);
  return result;
}

/** Moves a stage to a position (1 first), between the brief and the final stage. Returns where it landed. */
export async function moveStage(projectId: string, stage: string, toPosition: number): Promise<ActionResult<{ position: number }>> {
  const data = parse(z.object({ projectId: Id, stage: StageKey, toPosition: z.number().int().min(1).max(stages.MAX_STAGES) }), {
    projectId,
    stage,
    toPosition,
  });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => ({ position: stages.moveStage(t, owner, data.projectId, data.stage, data.toPosition, ctx) }));
}

/** "Move earlier" or "Move later". Returns the new position. */
export async function moveStageBy(projectId: string, stage: string, direction: "earlier" | "later"): Promise<ActionResult<{ position: number }>> {
  const data = parse(z.object({ projectId: Id, stage: StageKey, direction: z.enum(["earlier", "later"]) }), { projectId, stage, direction });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => ({ position: stages.moveStageBy(t, owner, data.projectId, data.stage, data.direction, ctx) }));
}

/** Removes a stage the student added; its pictures move to the references. */
export async function removeStage(projectId: string, stage: string): Promise<ActionResult<{ label: string; movedToReferences: number }>> {
  const data = parse(z.object({ projectId: Id, stage: StageKey }), { projectId, stage });
  if (!data) return INVALID;
  const result = await edit((t, owner, ctx) => stages.removeStage(t, owner, data.projectId, data.stage, ctx));
  if (result.ok) await syncPortfolioProjects([data.projectId]);
  return result;
}

/** Adds one item (or several) to a stage's "Still needed" list. */
export async function addChecklistItems(projectId: string, stage: string, labels: string[]): Promise<ActionResult> {
  const data = parse(
    z.object({ projectId: Id, stage: StageKey, labels: z.array(z.string().max(400)).min(1).max(stages.MAX_CHECKLIST) }),
    { projectId, stage, labels },
  );
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    stages.addChecklistItems(t, owner, data.projectId, data.stage, data.labels, ctx);
    return null;
  });
}

/** Takes the item at `index` off a stage's list; with `label`, only while it is still that item. */
export async function removeChecklistItem(projectId: string, stage: string, index: number, label: string | null = null): Promise<ActionResult> {
  const data = parse(
    z.object({ projectId: Id, stage: StageKey, index: z.number().int().min(0).max(200), label: z.string().max(400).nullable() }),
    { projectId, stage, index, label },
  );
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    stages.removeChecklistItem(t, owner, data.projectId, data.stage, data.index, data.label, ctx);
    return null;
  });
}
