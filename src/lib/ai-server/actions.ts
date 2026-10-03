"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { editAsStudent } from "../store/student";
import { MAX_STAGE_BODY } from "../store/edits";
import { addAssistantNote } from "./stage-notes";

// The Assistant's "Add to stage notes" (./stage-notes.ts): checked here, since every export
// of a "use server" file is a public endpoint, run as the signed-in student (editAsStudent,
// which refreshes the pages, so the Workbench shows the notes at once) and answered with an
// ActionResult, never a throw.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Input = z.object({
  projectId: z.string().min(1).max(100),
  actionId: z.string().min(1).max(100),
  stage: z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .nullable(),
  text: z.string().trim().min(1).max(MAX_STAGE_BODY),
});

/** Adds an Assistant result, as the student kept it, to a stage's notes. Answers the stage's name. */
export async function addAssistantToStageNotes(input: z.input<typeof Input>): Promise<ActionResult<{ stageLabel: string }>> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => ({ stageLabel: addAssistantNote(t, owner, parsed.data, ctx).label }));
}
