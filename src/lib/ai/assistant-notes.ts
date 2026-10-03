import { cleanStageText, noteSegments } from "@/components/studio/workbench/stage-text";
import type { StageAssistantNote } from "../types";

// A stage's text as it may leave the Studio: the student's own words only. The blocks the
// Assistant added with "Add to stage notes" (ProjectStage.assistant_notes: research answers
// with their sources, credits and licences, drafts, provocations, checks) stay in her Studio,
// marked as the Assistant's, and never reach a public page, the portfolio PDF or its preview
// (docs: "Never shown on public pages"; the user's rule on credits and sources). A block she
// has since edited no longer matches word for word, so it counts as hers, as the Workbench
// shows it.

/** The stage's own text with the Assistant's recorded blocks left out; null when nothing is left. */
export function studentOwnText(body: string | null | undefined, notes: readonly Pick<StageAssistantNote, "text">[] | null | undefined): string | null {
  if (!body?.trim()) return null;
  const text = cleanStageText(body);
  const blocks = (notes ?? []).map((note) => note.text);
  if (blocks.length === 0) return text;
  const own = noteSegments(text, blocks)
    .filter((segment) => !segment.assistant)
    .map((segment) => segment.text.trim())
    .filter(Boolean);
  return own.length > 0 ? own.join("\n\n") : null;
}
