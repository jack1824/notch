import { STAGE_COUNT } from "./constants";
import type { ProjectStage } from "./types";

// Project progress, as drawn by the Tape. Agreed at M0 (2026-09-29): completed stages plus
// the share of the current stage's checklist that is done, over seven. Unlike a plain
// completed/7 it moves while a student works through a stage. On the mock data it gives
// 78.6%, 50% and 21.4%; the mockups' hand-typed 78%, 50% and 22% are within a point.

/**
 * The lowest-position stage with no completed_at, or null if there is none. A project has
 * seven stage rows, so null means done only when all seven are present: check
 * stages.length === STAGE_COUNT before saying "All stages done".
 */
export function currentStage(stages: readonly ProjectStage[]): ProjectStage | null {
  return (
    [...stages]
      .sort((a, b) => a.position - b.position)
      .find((stage) => stage.completed_at === null) ?? null
  );
}

/** 0–1 */
export function projectProgress(stages: readonly ProjectStage[]): number {
  const completed = stages.filter((stage) => stage.completed_at !== null).length;
  const current = currentStage(stages);
  const checklist = current?.checklist ?? [];
  const partial =
    checklist.length > 0 ? checklist.filter((item) => item.done).length / checklist.length : 0;

  return Math.min(1, (completed + partial) / STAGE_COUNT);
}
