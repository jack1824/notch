import type { StudioPictureView, WorkbenchStageView } from "@/lib/data/studio";
import type { StageKey } from "./stage-state";

// The pictures of a project as the student arranges them on the Workbench: added from the
// Swatchbook, taken out of a stage or the references, moved, or made the cover (moved first
// in the final stage). Each change shows at once over the saved pictures (the page's props)
// while its action saves it (addItemsToProject, removeItemFromProject, moveItemInProject), as
// the store applies it: a stage takes pictures only, the references take anything, and an
// item already there is not added twice.

export interface ProjectPictures {
  stages: WorkbenchStageView[];
  references: StudioPictureView[];
}

export type PictureChange =
  | { kind: "add"; stage: StageKey | null; pictures: StudioPictureView[] }
  | { kind: "remove"; stage: StageKey | null; itemId: string }
  | { kind: "move"; stage: StageKey | null; itemId: string; toIndex: number };

function moved<T extends { id: string }>(list: readonly T[], itemId: string, toIndex: number): T[] {
  const from = list.findIndex((entry) => entry.id === itemId);
  if (from < 0) return [...list];
  const next = list.filter((_, i) => i !== from);
  const to = Math.max(0, Math.min(next.length, Math.trunc(toIndex)));
  next.splice(to, 0, list[from]);
  return next;
}

function added(list: readonly StudioPictureView[], pictures: readonly StudioPictureView[]): StudioPictureView[] {
  const have = new Set(list.map((entry) => entry.id));
  const fresh = pictures.filter((picture) => {
    if (have.has(picture.id)) return false;
    have.add(picture.id);
    return true;
  });
  return fresh.length > 0 ? [...list, ...fresh] : [...list];
}

/** The project's pictures with one change applied. */
export function applyPictureChange(state: ProjectPictures, change: PictureChange): ProjectPictures {
  if (change.stage === null) {
    const references =
      change.kind === "add"
        ? added(state.references, change.pictures)
        : change.kind === "remove"
          ? state.references.filter((picture) => picture.id !== change.itemId)
          : moved(state.references, change.itemId, change.toIndex);
    return { ...state, references };
  }
  const stages = state.stages.map((stage) => {
    if (stage.key !== change.stage) return stage;
    if (change.kind === "add") {
      return { ...stage, pictures: added(stage.pictures, change.pictures.filter((picture) => picture.kind === "image")) };
    }
    if (change.kind === "remove") {
      return {
        ...stage,
        pictures: stage.pictures.filter((picture) => picture.id !== change.itemId),
        links: stage.links.filter((link) => link.id !== change.itemId),
      };
    }
    return { ...stage, pictures: moved(stage.pictures, change.itemId, change.toIndex) };
  });
  return { ...state, stages };
}
