import { STAGE_COUNT } from "./constants";
import type { ProjectStage } from "./types";

// Project progress, as drawn by the Tape. Agreed at M0 (2026-09-29): completed stages plus
// the share of the current stage's checklist that is done, over seven. Unlike a plain
// completed/7 it moves while a student works through a stage, which matches the approved
// mockups (Monsoon 5 done + 2 of 4 ticked = 79%).

/** The first stage that is not complete, or null when all seven are done. */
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
