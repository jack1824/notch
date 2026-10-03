import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import { contrastRatio, WHITE } from "@/lib/color";
import type { ChecklistItem } from "@/lib/types";

// The Workbench's live stage state: what the student has ticked and marked done on the
// project page. It starts from the saved stages (the page's props), and a tick or a done
// stage shows at once, as an optimistic change on top of them, while setChecklistItem or
// setStageDone (src/app/studio/actions.ts) saves it; the refreshed props then carry it.
// Statuses and progress follow the same rule as src/lib/progress.ts (the lowest stage that
// is not done is the current one; progress is completed stages plus the current stage's
// checklist share), but over however many stages the project has, never a fixed seven
// (docs/BRANCH_AI_PLAN.md §3).

export type StageKey = WorkbenchStageView["key"];

export interface LiveStage {
  done: boolean;
  /** Skipped stages leave the progress count (docs/BRANCH_AI_PLAN.md §3). */
  skipped: boolean;
  checklist: ChecklistItem[];
}

export type LiveStages = Record<StageKey, LiveStage>;

export const STATUS_LABEL: Record<StageStatus, string> = {
  done: "Done",
  current: "In progress",
  upcoming: "Not started",
  skipped: "Skipped",
};

/** The stage state as the data gives it: done when it has a completion date. */
export function initialLiveStages(stages: readonly WorkbenchStageView[]): LiveStages {
  return Object.fromEntries(
    stages.map((stage) => [
      stage.key,
      {
        done: stage.completedAt !== null,
        skipped: stage.status === "skipped",
        checklist: stage.checklist.map((item) => ({ ...item })),
      },
    ]),
  ) as LiveStages;
}

/**
 * One change the student makes on the stage panel: a tick, the stage marked done or not, or
 * an item added to or taken off the "Still needed" list.
 */
export type LiveChange =
  | { stage: StageKey; kind: "item"; index: number; done: boolean }
  | { stage: StageKey; kind: "stage"; done: boolean }
  | { stage: StageKey; kind: "add-items"; labels: string[] }
  | { stage: StageKey; kind: "remove-item"; index: number; label: string };

/** A list item as the store keeps it (src/lib/store/edits-stages.ts, addChecklistItems). */
export function cleanItemLabel(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_ITEM_LABEL).trim();
}

/** The longest list item the store keeps (MAX_CHECKLIST_LABEL). */
export const MAX_ITEM_LABEL = 120;
/** The most items a stage lists (MAX_CHECKLIST). */
export const MAX_ITEMS = 30;

/** The stages with one change applied (the optimistic state while it saves). */
export function applyLiveChange(live: LiveStages, change: LiveChange): LiveStages {
  const entry = live[change.stage];
  if (!entry) return live;
  if (change.kind === "stage") return { ...live, [change.stage]: { ...entry, done: change.done } };
  if (change.kind === "add-items") {
    // As the store adds them: cleaned, and an item the list already has (case aside) once.
    const have = new Set(entry.checklist.map((item) => item.label.toLowerCase()));
    const added = change.labels.map(cleanItemLabel).filter((label) => {
      if (!label || have.has(label.toLowerCase())) return false;
      have.add(label.toLowerCase());
      return true;
    });
    if (added.length === 0) return live;
    return { ...live, [change.stage]: { ...entry, checklist: [...entry.checklist, ...added.map((label) => ({ label, done: false }))] } };
  }
  if (change.kind === "remove-item") {
    // Only while the item is still where it was, as the store checks.
    if (entry.checklist[change.index]?.label !== change.label) return live;
    return { ...live, [change.stage]: { ...entry, checklist: entry.checklist.filter((_, i) => i !== change.index) } };
  }
  // The saved list can change under a pending tick (a stage marked done keeps no template
  // list); a tick for an item that is no longer there changes nothing.
  if (change.index >= entry.checklist.length) return live;
  const checklist = entry.checklist.map((item, i) => (i === change.index ? { ...item, done: change.done } : item));
  return { ...live, [change.stage]: { ...entry, checklist } };
}

/**
 * Each stage's status in track order: skipped stays skipped, done is done, the first stage
 * neither done nor skipped is current, the rest upcoming.
 */
export function liveStatuses(
  stages: readonly WorkbenchStageView[],
  live: LiveStages,
): Record<StageKey, StageStatus> {
  const current = stages.find((stage) => !live[stage.key]?.done && !live[stage.key]?.skipped)?.key ?? null;
  return Object.fromEntries(
    stages.map((stage) => [
      stage.key,
      live[stage.key]?.skipped
        ? "skipped"
        : live[stage.key]?.done
          ? "done"
          : stage.key === current
            ? "current"
            : "upcoming",
    ]),
  ) as Record<StageKey, StageStatus>;
}

/**
 * 0–1: completed stages plus the current stage's checklist share, over the stages that are
 * not skipped (the same rule as src/lib/progress.ts).
 */
export function liveProgress(stages: readonly WorkbenchStageView[], live: LiveStages): number {
  const counted = stages.filter((stage) => !live[stage.key]?.skipped);
  if (counted.length === 0) return 0;
  const completed = counted.filter((stage) => live[stage.key]?.done).length;
  const current = counted.find((stage) => !live[stage.key]?.done);
  const checklist = current ? (live[current.key]?.checklist ?? []) : [];
  const partial =
    checklist.length > 0 ? checklist.filter((item) => item.done).length / checklist.length : 0;
  return Math.min(1, (completed + partial) / counted.length);
}

/**
 * Whether a color tile needs a 1px line edge to stand off the card it sits on: the palest
 * student colors (Rice white, Raw khadi) all but vanish on it otherwise.
 */
export function needsEdge(color: string): boolean {
  return contrastRatio(color, WHITE) < 1.5;
}
