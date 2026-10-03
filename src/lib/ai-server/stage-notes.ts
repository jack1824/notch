import { EditError, ownProject, type EditContext } from "../store/edits";
import { ownAiAction } from "../store/edits-ai";
import { appendStageNotes, type AssistantSource } from "../store/edits-stages";
import type { Tables } from "../store/tables";
import type { AiActionCapability, Profile, ProjectStage, StageKey, UUID } from "../types";

// "Add to stage notes" from an Assistant result (docs/SCREENS.md §13; docs/DESIGN_SYSTEM.md,
// "AI output": every card's accept action): a writing draft, provocations, a Range Critic
// observation or a technical check, as the student kept it on the card, appended to a stage's
// notes and recorded as the Assistant's (appendStageNotes: project_stages.assistant_notes,
// with the AI log row, which is marked applied). Pure, like the edits; the server action is
// ./actions.ts. The research answer has its own (src/app/studio/research/actions.ts).

/** The results that can be added to a stage's notes. */
export const NOTE_CAPABILITIES: readonly AiActionCapability[] = ["writing", "provocations", "range_critic", "technical_checker"];

export interface AssistantNoteInput {
  projectId: UUID;
  actionId: UUID;
  /** The stage to add to; null adds to the stage the action was asked from. */
  stage: StageKey | null;
  text: string;
}

/**
 * Appends the text to the stage's notes as the Assistant's, for the student's own finished
 * result on this project. The Brief stage keeps the faculty's brief and takes no notes.
 */
export function addAssistantNote(t: Tables, owner: Profile, input: AssistantNoteInput, ctx: EditContext): ProjectStage {
  const project = ownProject(t, owner, input.projectId);
  const action = ownAiAction(t, owner, input.actionId);
  if (action.project_id !== project.id) throw new EditError("That Assistant result belongs to another project. Reload the page and try again.");
  if (action.status !== "ok") throw new EditError("That Assistant result did not finish, so there is nothing to add.");
  if (!NOTE_CAPABILITIES.includes(action.capability)) throw new EditError("That Assistant result is added another way.");
  const key = input.stage ?? action.stage;
  if (!key) throw new EditError("Choose the stage to add this to.");
  if (key === "brief") throw new EditError("The Brief stage keeps your brief as it was given. Add this to another stage.");
  const source: AssistantSource = { capability: action.capability, aiActionId: action.id };
  return appendStageNotes(t, owner, project.id, key, input.text, source, ctx);
}
