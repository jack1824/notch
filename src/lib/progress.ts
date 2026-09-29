import type { ProjectStage } from "./types";

// Project progress, as drawn by the Tape. Agreed at M0 (2026-09-29) and kept for flexible
// stages at B0: the completed stages plus the share of the current stage's checklist that is
// done, over the stages that are not skipped. Unlike a plain count it moves while a student
// works through a stage. A project has as many stages as its template gave it (9 for Fashion
// Design, 8 for Textile Design, 7 for the general template) plus any it added.

/** The stages that count: not skipped, in order. */
export function countedStages(stages: readonly ProjectStage[]): ProjectStage[] {
  return [...stages].filter((stage) => stage.skipped_at === null).sort((a, b) => a.position - b.position);
}

/**
 * The lowest-position stage that is neither done nor skipped, or null when every counted stage
 * is done (or there are none: check the count before saying "All stages done").
 */
export function currentStage(stages: readonly ProjectStage[]): ProjectStage | null {
  return countedStages(stages).find((stage) => stage.completed_at === null) ?? null;
}

/** 0–1 */
export function projectProgress(stages: readonly ProjectStage[]): number {
  const counted = countedStages(stages);
  if (counted.length === 0) return 0;
  const completed = counted.filter((stage) => stage.completed_at !== null).length;
  const checklist = currentStage(stages)?.checklist ?? [];
  const partial =
    checklist.length > 0 ? checklist.filter((item) => item.done).length / checklist.length : 0;

  return Math.min(1, (completed + partial) / counted.length);
}
