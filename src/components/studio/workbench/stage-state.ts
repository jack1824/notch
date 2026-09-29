import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import { contrastRatio, WHITE } from "@/lib/color";
import type { ChecklistItem } from "@/lib/types";

// The Workbench's live stage state: what the student has ticked and marked done on the
// project page, kept in client state until the stage tables exist. Statuses and progress
// follow the same rule as src/lib/progress.ts (the lowest stage that is not done is the
// current one; progress is completed stages plus the current stage's checklist share), but
// over however many stages the project has, never a fixed seven (docs/BRANCH_AI_PLAN.md §3).

export type StageKey = WorkbenchStageView["key"];

export interface LiveStage {
  done: boolean;
  checklist: ChecklistItem[];
}

export type LiveStages = Record<StageKey, LiveStage>;

export const STATUS_LABEL: Record<StageStatus, string> = {
  done: "Done",
  current: "In progress",
  upcoming: "Not started",
};

/** The stage state as the data gives it: done when it has a completion date. */
export function initialLiveStages(stages: readonly WorkbenchStageView[]): LiveStages {
  return Object.fromEntries(
    stages.map((stage) => [
      stage.key,
      { done: stage.completedAt !== null, checklist: stage.checklist.map((item) => ({ ...item })) },
    ]),
  ) as LiveStages;
}

/** Each stage's status in track order: done, the first stage not done is current, the rest upcoming. */
export function liveStatuses(
  stages: readonly WorkbenchStageView[],
  live: LiveStages,
): Record<StageKey, StageStatus> {
  const current = stages.find((stage) => !live[stage.key]?.done)?.key ?? null;
  return Object.fromEntries(
    stages.map((stage) => [
      stage.key,
      live[stage.key]?.done ? "done" : stage.key === current ? "current" : "upcoming",
    ]),
  ) as Record<StageKey, StageStatus>;
}

/** 0–1: completed stages plus the current stage's checklist share, over the stage count. */
export function liveProgress(stages: readonly WorkbenchStageView[], live: LiveStages): number {
  if (stages.length === 0) return 0;
  const completed = stages.filter((stage) => live[stage.key]?.done).length;
  const current = stages.find((stage) => !live[stage.key]?.done);
  const checklist = current ? (live[current.key]?.checklist ?? []) : [];
  const partial =
    checklist.length > 0 ? checklist.filter((item) => item.done).length / checklist.length : 0;
  return Math.min(1, (completed + partial) / stages.length);
}

/**
 * Whether a color tile needs a 1px line edge to stand off the card it sits on: the palest
 * student colors (Rice white, Raw khadi) all but vanish on it otherwise.
 */
export function needsEdge(color: string): boolean {
  return contrastRatio(color, WHITE) < 1.5;
}
