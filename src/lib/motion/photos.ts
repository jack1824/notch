import { fileHref } from "../files";
import type { Tables } from "../store/tables";
import type { Profile, UUID } from "../types";

// The photos a motion ad can start from: the project's own stored pictures (docs/SCREENS.md
// §9, the source photo picker). A garment flat is a drawing, so it has no depth for the
// camera to move around; only pictures with a stored file count. The final looks come
// first, then the other stages in order, then the references strip.

export interface MotionAdPhoto {
  id: UUID;
  /** Where the browser loads it (fileHref). */
  src: string;
  /** The item's alt text, else its title, else a plain name for it. */
  label: string;
  width: number;
  height: number;
}

/** The student's own project's photos, best first; empty for a project that is not theirs. */
export function projectPhotos(t: Tables, owner: Profile, projectId: UUID): MotionAdPhoto[] {
  const project = t.projects.find((candidate) => candidate.id === projectId && candidate.owner_id === owner.id);
  if (!project) return [];
  const positions = new Map(
    t.project_stages.filter((stage) => stage.project_id === project.id).map((stage) => [stage.stage, stage.position]),
  );
  // Final looks first, then each stage in its place, then the references strip (no stage).
  const rank = (stage: string | null) =>
    stage === "final" ? -1 : stage === null ? Number.MAX_SAFE_INTEGER : (positions.get(stage) ?? Number.MAX_SAFE_INTEGER - 1);
  const links = t.project_items
    .filter((link) => link.project_id === project.id)
    .sort((a, b) => rank(a.stage) - rank(b.stage) || a.position - b.position);

  const seen = new Set<UUID>();
  const photos: MotionAdPhoto[] = [];
  for (const link of links) {
    if (seen.has(link.item_id)) continue;
    const item = t.items.find((candidate) => candidate.id === link.item_id && candidate.owner_id === owner.id);
    const src = item && item.kind === "image" ? fileHref(item.storage_path) : null;
    if (!item || !src) continue;
    seen.add(item.id);
    const label = item.alt_text?.trim() || item.title?.trim() || "Project photo";
    photos.push({ id: item.id, src, label, width: item.width, height: item.height });
  }
  return photos;
}
