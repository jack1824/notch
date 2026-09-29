// Mock data, shaped exactly like src/lib/types.ts so each screen can move to Supabase by
// swapping the data source (M4–M6). Content comes from docs/mockups; see each file.
//
// The exports below are whole tables, every student included, as the database will hold
// them: filter by owner (and status) where a screen shows one student's work.

import type { Item, Profile, Project, ProjectItem, ProjectStage } from "../types";
import { items as aditiItems } from "./items";
import { aditi } from "./profile";
import { projectItems as aditiProjectItems } from "./project-items";
import { projects as aditiProjects, projectStages as aditiStages } from "./projects";
import {
  showcaseItems,
  showcaseProfiles,
  showcaseProjectItems,
  showcaseProjects,
  showcaseStages,
} from "./showcase";

export { ID, mockId } from "./ids";
export { COLORS } from "./colors";
export { SHOWCASE_ID } from "./showcase";
export { PLACEHOLDER_GARMENT } from "./garments";
export { monsoonLook3, techPacks } from "./tech-pack";
export * as studioMock from "./studio";
export { aditi };

export const profiles: Profile[] = [aditi, ...showcaseProfiles];
export const projects: Project[] = [...aditiProjects, ...showcaseProjects];
export const projectStages: ProjectStage[] = [...aditiStages, ...showcaseStages];
export const items: Item[] = [...aditiItems, ...showcaseItems];
export const projectItems: ProjectItem[] = [...aditiProjectItems, ...showcaseProjectItems];

/** Aditi's projects in progress: the three on her Today and Workbench. */
export const studioProjects: Project[] = aditiProjects.filter(
  (project) => project.status === "active",
);
