"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { applyBriefDecode as applyBrief, briefChoiceSchema, type BriefApplied } from "@/lib/ai-server/apply";
import { aiLogView, type AiLogView } from "@/lib/data/ai-log";
import { getStudioSession } from "@/lib/data/toolkit-common";
import { setShowAiLog as setShow } from "@/lib/store/edits-ai";
import { editAsStudent as edit } from "@/lib/store/student";

// The Assistant's saves (docs/BRANCH_AI_PLAN.md §7.3 and §7.5): accepting a result into the
// student's work, the AI log tab, and whether "How AI was used" shows on her portfolio. Each
// checks its input (every export of a "use server" file is a public endpoint), runs one pure
// edit from src/lib/ai-server/apply.ts or src/lib/store/edits-ai.ts as the signed-in student
// (editAsStudent, which refreshes the pages) and answers with an ActionResult. Results reach
// her work only through these, after she confirms on the card. Drafts, provocations, Range
// Critic and technical check results go into a stage's notes with "Add to stage notes"
// (addAssistantToStageNotes in src/lib/ai-server/actions.ts, marked as the Assistant's).

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(100);

/** "Add milestones and checklists": the brief decoder's card as the student kept and edited it. */
export async function applyBriefDecode(projectId: string, actionId: string, choice: unknown): Promise<ActionResult<BriefApplied>> {
  const data = z.object({ projectId: Id, actionId: Id, choice: briefChoiceSchema }).safeParse({ projectId, actionId, choice });
  if (!data.success) return INVALID;
  return edit((t, owner, ctx) => applyBrief(t, owner, data.data.projectId, data.data.actionId, data.data.choice, ctx));
}

/** "Show on my portfolio": whether "How AI was used" appears on the public project page. */
export async function setShowAiLog(projectId: string, show: boolean): Promise<ActionResult> {
  const data = z.object({ projectId: Id, show: z.boolean() }).safeParse({ projectId, show });
  if (!data.success) return INVALID;
  return edit((t, owner, ctx) => {
    setShow(t, owner, data.data.projectId, data.data.show, ctx);
    return null;
  });
}

/** The AI log tab: every finished action on the project, newest first. */
export async function loadAiLog(projectId: string): Promise<ActionResult<AiLogView>> {
  const id = Id.safeParse(projectId);
  if (!id.success) return INVALID;
  const { t, owner } = await getStudioSession();
  const view = aiLogView(t, owner, id.data);
  return view ? { ok: true, value: view } : { ok: false, error: "That project is not in your Studio." };
}
