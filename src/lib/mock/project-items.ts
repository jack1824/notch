import type { ProjectItem, StageKey, UUID } from "../types";
import { ID } from "./ids";

// Which items each project references. stage null = the references strip on the
// Workbench; a stage key = shown in that chapter. Monsoon's strip is the five tiles in
// docs/mockups/Workbench.dc.html, and its mood board grid is the six tiles in
// Portfolio.dc.html, in that order. Its other chapters reuse the items they plainly show.

function place(projectId: UUID, stage: StageKey | null, itemIds: UUID[]): ProjectItem[] {
  return itemIds.map((itemId, position) => ({
    project_id: projectId,
    item_id: itemId,
    stage,
    position,
  }));
}

const { item, project } = ID;

export const projectItems: ProjectItem[] = [
  ...place(project.monsoon, null, [
    item.ajrakh,
    item.lateriteWall,
    item.monsoonSky,
    item.sketchbookScan,
    item.instagramShare,
  ]),
  ...place(project.monsoon, "research", [item.ajrakh, item.monsoonSky]),
  ...place(project.monsoon, "moodboard", [
    item.lateriteWall,
    item.monsoonSky,
    item.sketchbookScan,
    item.instagramShare,
    item.ajrakh,
    item.koraSwatch,
  ]),
  ...place(project.monsoon, "sketches", [item.sketchbookScan]),
  ...place(project.monsoon, "fabric", [item.koraSwatch]),
  ...place(project.monsoon, "final", [item.monsoonFinal]),

  ...place(project.kolam, null, [item.kolamThreshold, item.turmericYarn]),
  ...place(project.kolam, "moodboard", [item.kolamThreshold, item.turmericYarn]),
  // The yarn swatch its Sketches checklist ticks (projects.ts).
  ...place(project.kolam, "sketches", [item.turmericYarn]),

  ...place(project.indigo, null, [item.denimShare, item.workwearBoard]),
  ...place(project.indigo, "research", [item.workwearBoard]),
];
