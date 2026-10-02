import * as z from "zod";
import { calendarDate } from "../ai/capabilities/shared";
import { normalizeText } from "../ai/sources/quotes";
import { EditError, ownProject, ownStage, touch, type EditContext } from "../store/edits";
import { markAiApplied, ownAiAction } from "../store/edits-ai";
import type { Tables } from "../store/tables";
import type { AiAction, CalendarEntry, Profile, ProjectStage, StageKey, UUID } from "../types";
import { checklistOf } from "./context";

// What happens when the student accepts an Assistant result (docs/BRANCH_AI_PLAN.md §7.5:
// "Results render as structured cards the student can accept into checklists, calendar, notes
// or discard"; Assistant.dc.html: "Nothing is added until you confirm"). Pure edits, like
// src/lib/store/edits*.ts, run by the server actions in src/app/studio/assistant/actions.ts.
// Each takes what the student kept and edited on the card (it is hers now), checks that the
// result is her own finished action on the same project, adds it, and marks the action
// applied (markAiApplied keeps the first time).
//
// Notes are not accepted here yet: a stage's notes have no editor in the Workbench (only the
// Brief does), so Assistant text added there could not be edited, would carry no "Assistant"
// label and would be published as the chapter's text. Drafts and provocations are copied
// instead (WritingCard, ProvocationsCard) until that editor and a provenance flag exist.

/** Checklist items a stage keeps at most; an accept never pushes a list past it. */
export const MAX_CHECKLIST = 40;

const line = (max: number) => z.string().trim().min(1).max(max);

/** The brief decoder's card as the student confirmed it: the milestones and checklist items she kept, as she edited them. */
export const briefChoiceSchema = z.object({
  milestones: z
    .array(
      z.object({
        task: line(160),
        starts_on: z.string().nullable().default(null),
        ends_on: z.string().nullable().default(null),
      }),
    )
    .max(12)
    .default([]),
  checklist: z.array(z.object({ stage: line(40), label: line(160) })).max(20).default([]),
});

export type BriefChoice = z.infer<typeof briefChoiceSchema>;

export interface BriefApplied {
  /** Milestones put on the calendar. */
  calendar: number;
  /** Items added to stage checklists. */
  checklist: number;
  /** Milestones without a date (no jury date yet), and items already on their list: left out. */
  skipped: number;
}

/** The student's own finished result of this capability, on this project. */
function ownResult(t: Tables, owner: Profile, actionId: UUID, projectId: UUID, capabilities: readonly AiAction["capability"][]): AiAction {
  const action = ownAiAction(t, owner, actionId);
  if (!capabilities.includes(action.capability) || action.project_id !== projectId) {
    throw new EditError("That Assistant result belongs to another project. Reload the page and try again.");
  }
  if (action.status !== "ok") throw new EditError("That Assistant result did not finish, so there is nothing to add.");
  return action;
}

const key = (text: string) => normalizeText(text);

/**
 * "Add milestones and checklists": each dated milestone goes on the calendar as
 * "<project>: <task>" on its last day, each checklist item onto its stage's "Still needed" list
 * (a stage still showing its template's list keeps that list and gains the item). Repeats of
 * what is already there are left out, and so are milestones with no date: without a jury date
 * the plan is in weeks only.
 */
export function applyBriefDecode(t: Tables, owner: Profile, projectId: UUID, actionId: UUID, choice: BriefChoice, ctx: EditContext): BriefApplied {
  const project = ownProject(t, owner, projectId);
  ownResult(t, owner, actionId, project.id, ["brief_decoder"]);
  const applied: BriefApplied = { calendar: 0, checklist: 0, skipped: 0 };

  for (const milestone of choice.milestones) {
    const date = calendarDate(milestone.ends_on) ?? calendarDate(milestone.starts_on);
    if (!date) {
      applied.skipped += 1;
      continue;
    }
    const title = `${project.title}: ${milestone.task.trim()}`.slice(0, 200);
    const exists = t.calendar_entries.some((entry) => entry.owner_id === owner.id && entry.date === date && key(entry.title) === key(title));
    if (exists) {
      applied.skipped += 1;
      continue;
    }
    const entry: CalendarEntry = { id: ctx.newId(), owner_id: owner.id, date, title, kind: "personal" };
    t.calendar_entries.push(entry);
    applied.calendar += 1;
  }

  const stages = new Map<StageKey, ProjectStage>();
  for (const item of choice.checklist) {
    let stage = stages.get(item.stage);
    if (!stage) {
      stage = ownStage(t, owner, project.id, item.stage).stage;
      if (stage.skipped_at) throw new EditError(`${stage.label} is skipped. Bring it back before you add to its list.`);
      stage.checklist = checklistOf(project, stage);
      stages.set(item.stage, stage);
    }
    const label = item.label.trim();
    if (stage.checklist.some((existing) => key(existing.label) === key(label)) || stage.checklist.length >= MAX_CHECKLIST) {
      applied.skipped += 1;
      continue;
    }
    stage.checklist = [...stage.checklist, { label, done: false }];
    applied.checklist += 1;
  }

  if (applied.calendar === 0 && applied.checklist === 0) {
    throw new EditError(applied.skipped > 0 ? "All of that is already in your calendar and checklists." : "Choose something to add first.");
  }
  touch(project, ctx);
  markAiApplied(t, owner, actionId, ctx);
  return applied;
}
