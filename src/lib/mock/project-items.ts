import type { ProjectItem, StageKey, UUID } from "../types";
import { ID } from "./ids";
import { SHOWCASE_ID } from "./showcase";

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
  ...place(project.monsoon, "mood", [
    item.lateriteWall,
    item.monsoonSky,
    item.sketchbookScan,
    item.instagramShare,
    item.ajrakh,
    item.koraSwatch,
  ]),
  // The Ajrakh board's blocks are where the motif came from.
  ...place(project.monsoon, "motif", [item.ajrakh]),
  ...place(project.monsoon, "sampling", [item.koraSwatch]),
  // The look 3 sketch, beside its tech pack.
  ...place(project.monsoon, "application", [item.sketchbookScan]),
  ...place(project.monsoon, "final", [item.monsoonFinal]),

  ...place(project.kolam, null, [item.kolamThreshold, item.turmericYarn]),
  ...place(project.kolam, "mood", [item.kolamThreshold, item.turmericYarn]),
  // The yarn swatch its Motif development checklist ticks (projects.ts).
  ...place(project.kolam, "motif", [item.turmericYarn]),

  // Kora cotton (src/lib/mock/showcase.ts): the kora swatch from the material library.
  ...place(SHOWCASE_ID.project.kora, null, [item.koraSwatch]),
];
