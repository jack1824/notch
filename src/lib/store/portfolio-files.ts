import "server-only";

import { portfolioFileNames } from "../data/public";
import type { Project, UUID } from "../types";
import { copyToPortfolio, listPortfolioFiles, portfolioFilePath, readTables, removePortfolioFile, removePortfolioFolder } from "./db";
import type { Tables } from "./tables";

// Keeps each published project's portfolio folder in step with its page (round 3, M6): publish
// and "Update portfolio page" copy the pictures that are missing and remove those no longer on
// the page; unpublishing or deleting the project removes the folder; deleting an item removes
// its copies. The /api/portfolio route also copies a missing picture on first request, so a
// picture added to a published project shows without a re-publish. Every failure is logged
// and never fails the student's action. M4 swaps the file system for Supabase Storage.

/** Copies what the published page shows and is missing, and removes what it no longer shows. */
export async function syncPortfolioFiles(t: Tables, project: Project): Promise<void> {
  try {
    if (project.published_at === null) {
      await removePortfolioFolder(project.owner_id, project.id);
      return;
    }
    const wanted = portfolioFileNames(t, project);
    const present = new Set(await listPortfolioFiles(project.owner_id, project.id));
    for (const [name, storagePath] of wanted) {
      if (present.has(name)) continue;
      await copyToPortfolio(storagePath, project.owner_id, project.id).catch((error) => console.error(error));
    }
    for (const name of present) {
      if (!wanted.has(name)) await removePortfolioFile(project.owner_id, project.id, name).catch((error) => console.error(error));
    }
  } catch (error) {
    console.error(error);
  }
}

/** Syncs these projects from the store as it is now (after an edit that changed their pages). */
export async function syncPortfolioProjects(projectIds: readonly UUID[]): Promise<void> {
  if (projectIds.length === 0) return;
  try {
    const t = await readTables();
    for (const id of projectIds) {
      const project = t.projects.find((candidate) => candidate.id === id);
      if (project) await syncPortfolioFiles(t, project);
    }
  } catch (error) {
    console.error(error);
  }
}

/** Removes a project's portfolio folder (unpublished, deleted). */
export async function removePortfolioFiles(ownerId: string, projectId: string): Promise<void> {
  await removePortfolioFolder(ownerId, projectId).catch((error) => console.error(error));
}

/** Removes an item's copies (picture and cut-out) from every portfolio folder of its student. */
export async function removeItemFromPortfolios(ownerId: string, projectIds: readonly UUID[], files: readonly string[]): Promise<void> {
  for (const projectId of projectIds) {
    for (const storagePath of files) {
      const name = storagePath.split("/").pop();
      if (!name) continue;
      try {
        portfolioFilePath(ownerId, projectId, name);
        await removePortfolioFile(ownerId, projectId, name);
      } catch (error) {
        console.error(error);
      }
    }
  }
}
