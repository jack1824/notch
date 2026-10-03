import { templateFor } from "../disciplines";
import type { ChecklistItem, ProjectStage } from "../types";
import { mockId } from "./ids";

// Builds a project's stage rows from its discipline's template (src/lib/disciplines), as
// creating a project does (docs/DATA_MODEL.md, project_stages), with per-stage details layered
// on. Row ids run from `firstId`, one per template stage.

export type StageDetails = Partial<Pick<ProjectStage, "title" | "body" | "completed_at" | "skipped_at">> & {
  checklist?: ChecklistItem[];
};

export function stagesFromTemplate(
  projectId: string,
  firstId: number,
  discipline: string,
  details: Partial<Record<string, StageDetails>>,
  /** Marks every stage done at this time (a finished project) unless its details say otherwise. */
  allDoneAt: string | null = null,
): ProjectStage[] {
  return templateFor(discipline).map((stage, index) => {
    const own = details[stage.key];
    return {
      id: mockId(firstId + index),
      project_id: projectId,
      stage: stage.key,
      label: stage.label,
      is_custom: false,
      skipped_at: own?.skipped_at ?? null,
      position: index + 1,
      title: own?.title ?? null,
      body: own?.body ?? null,
      completed_at: own && "completed_at" in own ? (own.completed_at ?? null) : allDoneAt,
      checklist: own?.checklist ?? [],
      assistant_notes: [],
    };
  });
}
