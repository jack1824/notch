import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import type { StageKey } from "./stage-state";

// The Workbench's stage structure as the student edits it: renames, skips and moves show at
// once over the saved stages (the page's props) while stage-actions.ts saves them, in the
// order they were made; the refreshed props then carry them. The same rules as the store
// (src/lib/store/edits-stages.ts): the brief stays first and the final stage last, neither is
// skipped, and the stages between keep their order with positions 1..N. Adding and removing
// a stage wait for the server instead (the new stage's key, where its pictures go).

export type StageEdit =
  | { kind: "rename"; key: StageKey; label: string }
  | { kind: "skip"; key: StageKey; skipped: boolean }
  | { kind: "move"; key: StageKey; toPosition: number };

export const ALWAYS_ON: readonly StageKey[] = ["brief", "final"];

const STATUS_LABEL: Record<StageStatus, string> = {
  done: "Done",
  current: "In progress",
  upcoming: "Not started",
  skipped: "Skipped",
};

/** Positions, numbers and the move flags, recomputed for the stages in this order. */
export function renumberStages(stages: readonly WorkbenchStageView[]): WorkbenchStageView[] {
  const last = stages.length - 1;
  return stages.map((stage, index) => ({
    ...stage,
    position: index + 1,
    number: String(index + 1).padStart(2, "0"),
    canMoveEarlier: !stage.alwaysOn && index > 0 && stages[index - 1]?.key !== "brief",
    canMoveLater: !stage.alwaysOn && index < last && stages[index + 1]?.key !== "final",
  }));
}

/** The stages with one edit applied. An edit the store would refuse changes nothing. */
export function applyStageEdit(stages: WorkbenchStageView[], edit: StageEdit): WorkbenchStageView[] {
  const index = stages.findIndex((stage) => stage.key === edit.key);
  if (index < 0) return stages;
  const stage = stages[index];
  if (edit.kind === "rename") {
    const label = edit.label.replace(/\s+/g, " ").trim().slice(0, 60).trim();
    if (!label || label === stage.label) return stages;
    return stages.map((candidate, i) => (i === index ? { ...candidate, label } : candidate));
  }
  if (edit.kind === "skip") {
    if (ALWAYS_ON.includes(stage.key)) return stages;
    const status: StageStatus = edit.skipped ? "skipped" : stage.completedAt ? "done" : "upcoming";
    return stages.map((candidate, i) =>
      i === index ? { ...candidate, status, statusLabel: STATUS_LABEL[status] } : candidate,
    );
  }
  if (ALWAYS_ON.includes(stage.key)) return stages;
  const rest = stages.filter((_, i) => i !== index);
  const brief = rest.findIndex((candidate) => candidate.key === "brief");
  const final = rest.findIndex((candidate) => candidate.key === "final");
  const min = brief >= 0 ? brief + 1 : 0;
  const max = final >= 0 ? final : rest.length;
  const to = Math.max(min, Math.min(max, Math.trunc(edit.toPosition) - 1));
  if (to === index) return stages;
  rest.splice(to, 0, stage);
  return renumberStages(rest);
}

/** Where a stage lands moved one place earlier or later, or null when it cannot move that way. */
export function neighbourPosition(stage: WorkbenchStageView, direction: "earlier" | "later"): number | null {
  if (direction === "earlier") return stage.canMoveEarlier ? stage.position - 1 : null;
  return stage.canMoveLater ? stage.position + 1 : null;
}
