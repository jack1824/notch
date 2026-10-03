import type { Item, ItemKind, Profile, Project, UUID } from "../types";
import { ownItem, ownProject, syncHero, touch, type EditContext } from "./edits";
import type { Tables } from "./tables";

// Deleting a project or a Swatchbook item (docs/DATA_MODEL.md, "Deleting"; round 3 M6). Pure
// and owner-checked like ./edits.ts. Before the student confirms, the footprint (a project) or
// the usage (an item) says what goes and what stays; the delete then removes exactly that.
// Files are removed by the caller after the write (src/lib/store/student.ts).

// ---------------------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------------------

/** What deleting a project takes with it, and what stays, for the confirm. */
export interface ProjectFootprint {
  stages: number;
  /** Distinct items linked to it (stages and references): they stay in the Swatchbook. */
  pictures: number;
  techPack: boolean;
  /** Motion ads and reels made from it (their files go too). */
  madeFrom: number;
  /** Work in the tools that goes with it. */
  tools: { repeats: number; colorways: number; weaveDrafts: number; craftDocs: number; rangePlan: boolean; materials: number; fittings: number };
  /** Rows that stay, without the project: samples (the Sample Log is a library) and print exports. */
  kept: { samples: number; printExports: number };
  /** Its portfolio page goes offline. */
  published: boolean;
}

export function projectFootprint(t: Tables, project: Project): ProjectFootprint {
  const of = <T extends { project_id: UUID | null }>(rows: readonly T[]) => rows.filter((row) => row.project_id === project.id).length;
  return {
    stages: of(t.project_stages),
    pictures: new Set(t.project_items.filter((link) => link.project_id === project.id).map((link) => link.item_id)).size,
    techPack: t.tech_packs.some((pack) => pack.project_id === project.id),
    madeFrom: of(t.generated_assets),
    tools: {
      repeats: of(t.repeats),
      colorways: of(t.colorways),
      weaveDrafts: of(t.weave_drafts),
      craftDocs: of(t.craft_docs),
      rangePlan: t.range_plans.some((plan) => plan.project_id === project.id),
      materials: of(t.materials),
      fittings: of(t.fittings),
    },
    kept: { samples: of(t.samples), printExports: of(t.print_exports) },
    published: project.published_at !== null,
  };
}

/** Removes in place every row that matches. */
function removeWhere<T>(rows: T[], match: (row: T) => boolean): T[] {
  const removed: T[] = [];
  for (let index = rows.length - 1; index >= 0; index--) {
    if (match(rows[index])) removed.unshift(...rows.splice(index, 1));
  }
  return removed;
}

/**
 * "Delete project": the project, its stages, links, tech pack, generated assets and its work in
 * the tools go. Samples, print exports, the AI log, research runs and recorded visits stay with
 * no project (a library, history, the AI allowance count). Swatchbook items are never touched.
 * Returns the title and the generated assets' files, for the caller to remove.
 */
export function deleteProject(t: Tables, owner: Profile, projectId: UUID): { title: string; slug: string; assetFiles: string[] } {
  const project = ownProject(t, owner, projectId);
  const id = project.id;
  const mine = (row: { project_id: UUID | null }) => row.project_id === id;
  removeWhere(t.projects, (row) => row.id === id);
  removeWhere(t.project_stages, mine);
  removeWhere(t.project_items, mine);
  removeWhere(t.tech_packs, mine);
  const assets = removeWhere(t.generated_assets, mine);
  for (const repeat of removeWhere(t.repeats, mine)) {
    for (const colorway of t.colorways) if (colorway.repeat_id === repeat.id) colorway.repeat_id = null;
  }
  removeWhere(t.colorways, mine);
  removeWhere(t.weave_drafts, mine);
  removeWhere(t.craft_docs, mine);
  removeWhere(t.range_plans, mine);
  removeWhere(t.materials, mine);
  removeWhere(t.fittings, mine);
  for (const sample of t.samples) if (mine(sample)) Object.assign(sample, { project_id: null, stage: null });
  for (const row of t.print_exports) if (mine(row)) row.project_id = null;
  for (const row of t.ai_actions) if (mine(row)) row.project_id = null;
  for (const run of t.research_runs) if (mine(run)) Object.assign(run, { project_id: null, stage: null });
  for (const event of t.events) if (mine(event)) event.project_id = null;
  return {
    title: project.title,
    slug: project.slug,
    assetFiles: assets.map((asset) => asset.storage_path).filter((path): path is string => Boolean(path)),
  };
}

// ---------------------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------------------

/** Where one item is used, for the delete confirm (each list empty or 0 when it is not used there). */
export interface ItemUsage {
  kind: ItemKind;
  /** The projects it is in, in portfolio order. */
  projects: {
    projectId: UUID;
    title: string;
    /** The stage labels it is in, in stage order, then "references". */
    places: string[];
    published: boolean;
    /** It is the project's cover. */
    cover: boolean;
    /** The final look that becomes the cover once it goes; null when none is left. */
    nextCoverLabel: string | null;
  }[];
  /** Tech packs that show it as a flat (they draw the outline instead). */
  techPackFlats: { projectTitle: string; side: "front" | "back" }[];
  /** Rows that cannot exist without it and are deleted with it. */
  deletes: { repeats: number; colorways: number };
  /** Rows it is a photo or a pointer in: it comes out of them, they stay. */
  photoIn: { samples: number; fittings: number; craftDocs: number; rangeCells: number; materials: number };
  /** Print exports made from it: they keep their own files. */
  printExports: number;
}

/** The repeats that use the item as their motif. */
function motifRepeats(t: Tables, owner: Profile, itemId: UUID) {
  return t.repeats.filter((repeat) => repeat.owner_id === owner.id && repeat.motif_item_id === itemId);
}

/** The colorways that recolor the item, or a repeat deleted with it. */
function dependentColorways(t: Tables, owner: Profile, itemId: UUID, repeatIds: ReadonlySet<UUID>) {
  return t.colorways.filter(
    (colorway) => colorway.owner_id === owner.id && (colorway.source_item_id === itemId || (colorway.repeat_id !== null && repeatIds.has(colorway.repeat_id))),
  );
}

function rangeCellsWith(t: Tables, owner: Profile, itemId: UUID): number {
  let count = 0;
  for (const plan of t.range_plans) {
    if (plan.owner_id !== owner.id) continue;
    for (const look of plan.looks) for (const cell of Object.values(look.cells)) if (cell?.sketch_item_id === itemId) count++;
  }
  return count;
}

/** The item's title, or a plain word for it, for the confirm's sentences. */
function labelOf(item: Item | undefined): string | null {
  if (!item) return null;
  return item.title?.trim() || item.alt_text?.trim() || "a final look";
}

export function itemUsage(t: Tables, owner: Profile, itemId: UUID): ItemUsage {
  const item = ownItem(t, owner, itemId);
  const projects = t.projects
    .filter((project) => project.owner_id === owner.id && t.project_items.some((link) => link.project_id === project.id && link.item_id === item.id))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((project) => {
      const links = t.project_items.filter((link) => link.project_id === project.id && link.item_id === item.id);
      const stages = t.project_stages.filter((stage) => stage.project_id === project.id).sort((a, b) => a.position - b.position);
      const places = stages.filter((stage) => links.some((link) => link.stage === stage.stage)).map((stage) => stage.label);
      if (links.some((link) => link.stage === null)) places.push("references");
      const cover = project.hero_item_id === item.id;
      const nextId = cover
        ? t.project_items
            .filter((link) => link.project_id === project.id && link.stage === "final" && link.item_id !== item.id)
            .sort((a, b) => a.position - b.position)
            .map((link) => t.items.find((candidate) => candidate.id === link.item_id))
            .find((candidate) => candidate?.kind === "image")
        : undefined;
      return {
        projectId: project.id,
        title: project.title,
        places,
        published: project.published_at !== null,
        cover,
        nextCoverLabel: cover ? labelOf(nextId) : null,
      };
    });
  const techPackFlats: ItemUsage["techPackFlats"] = [];
  for (const pack of t.tech_packs) {
    const project = t.projects.find((candidate) => candidate.id === pack.project_id && candidate.owner_id === owner.id);
    if (!project) continue;
    if (pack.flats.front === item.id) techPackFlats.push({ projectTitle: project.title, side: "front" });
    if (pack.flats.back === item.id) techPackFlats.push({ projectTitle: project.title, side: "back" });
  }
  const repeats = motifRepeats(t, owner, item.id);
  const colorways = dependentColorways(t, owner, item.id, new Set(repeats.map((repeat) => repeat.id)));
  return {
    kind: item.kind,
    projects,
    techPackFlats,
    deletes: { repeats: repeats.length, colorways: colorways.length },
    photoIn: {
      samples: t.samples.filter((sample) => sample.owner_id === owner.id && sample.photo_item_ids.includes(item.id)).length,
      fittings: t.fittings.filter((fitting) => fitting.owner_id === owner.id && fitting.photo_item_ids.includes(item.id)).length,
      craftDocs: t.craft_docs.filter(
        (doc) =>
          doc.owner_id === owner.id &&
          (doc.steps.some((step) => step.photo_item_ids.includes(item.id)) || doc.motifs.some((motif) => motif.item_id === item.id)),
      ).length,
      rangeCells: rangeCellsWith(t, owner, item.id),
      materials: t.materials.filter((material) => material.owner_id === owner.id && material.swatch_item_id === item.id).length,
    },
    printExports: t.print_exports.filter((row) => row.owner_id === owner.id && row.source_item_id === item.id).length,
  };
}

/**
 * "Delete from Swatchbook", after the confirm (itemUsage): the item, its links (each project's
 * cover moves to its next final look), and the repeats and colorways that cannot exist
 * without it. Everything else that points at it lets go: tech pack flats, repeat and colorway
 * outputs, sample and craft photos, motifs, range sketches and material swatches. A fitting's
 * photo slot keeps its place as null (front, side, back). Print exports keep their files and
 * lose the pointer. Returns the item's files (picture and cut-out) and the published projects
 * it was on, for the caller.
 */
export function deleteItem(t: Tables, owner: Profile, itemId: UUID, ctx: EditContext): { files: string[]; projectIds: UUID[]; publishedProjectIds: UUID[] } {
  const item = ownItem(t, owner, itemId);
  const id = item.id;
  const touched = new Set<UUID>();

  for (const link of removeWhere(t.project_items, (link) => link.item_id === id)) touched.add(link.project_id);
  for (const projectId of touched) {
    const project = t.projects.find((candidate) => candidate.id === projectId && candidate.owner_id === owner.id);
    if (!project) continue;
    syncHero(t, project);
    touch(project, ctx);
  }
  for (const pack of t.tech_packs) {
    if (pack.flats.front === id) pack.flats.front = null;
    if (pack.flats.back === id) pack.flats.back = null;
  }
  const repeats = motifRepeats(t, owner, id);
  const repeatIds = new Set(repeats.map((repeat) => repeat.id));
  const colorways = new Set(dependentColorways(t, owner, id, repeatIds));
  removeWhere(t.colorways, (colorway) => colorways.has(colorway));
  removeWhere(t.repeats, (repeat) => repeatIds.has(repeat.id));
  for (const colorway of t.colorways) if (colorway.repeat_id !== null && repeatIds.has(colorway.repeat_id)) colorway.repeat_id = null;
  for (const repeat of t.repeats) if (repeat.output_item_id === id) repeat.output_item_id = null;
  for (const colorway of t.colorways) if (colorway.output_item_id === id) colorway.output_item_id = null;
  for (const sample of t.samples) if (sample.photo_item_ids.includes(id)) sample.photo_item_ids = sample.photo_item_ids.filter((photo) => photo !== id);
  for (const fitting of t.fittings) {
    if (!fitting.photo_item_ids.includes(id)) continue;
    const slots = fitting.photo_item_ids.map((photo) => (photo === id ? null : photo));
    while (slots.length > 0 && slots[slots.length - 1] === null) slots.pop();
    fitting.photo_item_ids = slots;
  }
  for (const doc of t.craft_docs) {
    for (const step of doc.steps) if (step.photo_item_ids.includes(id)) step.photo_item_ids = step.photo_item_ids.filter((photo) => photo !== id);
    for (const motif of doc.motifs) if (motif.item_id === id) motif.item_id = null;
  }
  for (const plan of t.range_plans) {
    for (const look of plan.looks) for (const cell of Object.values(look.cells)) if (cell && cell.sketch_item_id === id) cell.sketch_item_id = null;
  }
  for (const material of t.materials) if (material.swatch_item_id === id) material.swatch_item_id = null;
  for (const row of t.print_exports) if (row.source_item_id === id) row.source_item_id = null;
  removeWhere(t.items, (candidate) => candidate.id === id);

  const projectIds = [...touched];
  return {
    files: [item.storage_path, item.cutout_path].filter((path): path is string => Boolean(path)),
    projectIds,
    publishedProjectIds: projectIds.filter((projectId) => t.projects.some((project) => project.id === projectId && project.published_at !== null)),
  };
}
