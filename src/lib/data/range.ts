import { fabricChoices } from "../materials/totals";
import { sanitizeLooks } from "../range/looks";
import type { FabricSource } from "../range/summary";
import type { RangeLook } from "../range/types";
import type { Tables } from "../store/tables";
import { TOOLS } from "../tools";
import type { Hex, PaletteColor, Profile, Project, StageKey, Timestamp, UUID } from "../types";
import { palettePulledFrom } from "./studio";
import { getStudioSession, toolContextLine, toolItems, toolStageOf, type ToolItemOption } from "./toolkit-common";

// The Range Planner's view (docs/SCREENS.md §23, docs/BRANCH_AI_PLAN.md §5.3,
// RangePlanner.dc.html): the project and its stage line, the stored plan (sanitized, since
// range_plans.looks is untyped jsonb), the palette a cell picks its color from, the fabrics it
// picks from the materials tracker, the sketches it can show (the Ideation stage's first), and
// what each look number holds elsewhere (fittings, material quantities), so removing a look can
// say what goes with it. Counting and checking the looks is the engine's (src/lib/range) and
// runs on the screen as the student edits. Pure builders over the tables plus an async getter,
// like src/lib/data/studio.ts.

/** The stage the Range Planner's sketches come from (the Fashion Design template's "Ideation sketches"). */
export const SKETCH_STAGE: StageKey = "ideation";

/** The most pictures the sketch picker offers: the project's first, then the newest. */
export const MAX_SKETCH_OPTIONS = 60;

/** The project as a project tool shows it (shared by the Range Planner, the Fit Log and Fabric and trims). */
export interface ToolPageProject {
  id: UUID;
  title: string;
  color: Hex;
  /** The Workbench project page. */
  href: string;
  /** "Indigo workwear, zero waste  |  Stage 5, Range plan" (RangePlanner.dc.html:28). */
  contextLine: string;
  /** The stage line's parts, so the title can link back on its own. */
  stageLine: string | null;
  /** projects.look_count: the planned number of looks, or null. */
  plannedLooks: number | null;
  published: boolean;
}

/** The project tools' addresses, for the links between them. */
export interface ProjectToolLinks {
  workbench: string;
  range: string;
  lineup: string;
  fit: string;
  materials: string;
  techPack: string;
}

export function projectToolLinks(projectId: UUID): ProjectToolLinks {
  return {
    workbench: `/studio/workbench/${projectId}`,
    range: TOOLS.range_planner.href(projectId),
    lineup: TOOLS.lineup.href(projectId),
    fit: TOOLS.fit_log.href(projectId),
    materials: TOOLS.materials_tracker.href(projectId),
    techPack: TOOLS.tech_pack.href(projectId),
  };
}

/** The student's own project with this id (any status, as the Workbench opens it), or null. */
export function ownProjectOrNull(t: Tables, owner: Profile, projectId: string): Project | null {
  return t.projects.find((project) => project.id === projectId && project.owner_id === owner.id) ?? null;
}

/** The project as the tool page names it, with the stage that offers `tool`. */
export function toolPageProject(
  t: Tables,
  project: Project,
  tool: "range_planner" | "fit_log" | "materials_tracker",
): ToolPageProject {
  const stage = toolStageOf(t, project, tool);
  const contextLine = toolContextLine({ title: project.title, stage });
  return {
    id: project.id,
    title: project.title,
    color: project.color,
    href: `/studio/workbench/${project.id}`,
    contextLine,
    stageLine: stage ? (stage.number === null ? stage.label : `Stage ${stage.number}, ${stage.label}`) : null,
    plannedLooks: project.look_count,
    published: project.published_at !== null,
  };
}

/** A picture a tool offers (a sketch, a fitting photo, a swatch). */
export type ToolPicture = Pick<ToolItemOption, "id" | "label" | "src" | "color" | "alt" | "width" | "height" | "inProject" | "stage">;

/** The pictures a tool's picker offers: the stage's first, then the project's, then the newest, at most `max`. */
export function toolPictures(t: Tables, owner: Profile, projectId: UUID, stage: StageKey, max = MAX_SKETCH_OPTIONS): ToolPicture[] {
  return toolItems(t, owner, { projectId, stage, kinds: ["image"] })
    .slice(0, max)
    .map(({ id, label, src, color, alt, width, height, inProject, stage: itemStage }) => ({
      id,
      label,
      src,
      color,
      alt,
      width,
      height,
      inProject,
      stage: itemStage,
    }));
}

/** What a look number holds outside the plan: the removal question names it. */
export interface LookInUse {
  look_no: number;
  fittings: number;
  /** Materials with a quantity for the look. */
  materials: number;
}

export interface RangePlannerView {
  project: ToolPageProject;
  /** The stored plan, or null before the student starts one. */
  plan: { looks: RangeLook[]; updatedAt: Timestamp } | null;
  /**
   * The colors a cell picks from: the project palette (else the palette pulled from its
   * pictures), then any color the plan already uses that the palette no longer has, so a cell
   * never loses its color by being opened.
   */
  palette: PaletteColor[];
  /** The fabrics a cell picks from, by name (fabricChoices). */
  fabrics: { material_id: UUID; name: string }[];
  /** Every material by id and name, to name a linked fabric by its current name. */
  materials: FabricSource[];
  /** Pictures a cell's sketch can be: the Ideation stage's first. */
  sketches: ToolPicture[];
  /** Look numbers with fittings or material quantities, ascending. */
  looksInUse: LookInUse[];
  /** The stage whose notes a Range Critic note is added to; null when the project has none for the plan. */
  notesStage: { label: string } | null;
  links: ProjectToolLinks;
}

/** The palette a cell offers: the project's (or its pictures'), then the plan's other colors. */
export function rangePalette(projectPalette: readonly PaletteColor[], looks: readonly RangeLook[]): PaletteColor[] {
  const palette = projectPalette.map((color) => ({ name: color.name, hex: color.hex.toUpperCase() }));
  const known = new Set(palette.map((color) => color.hex));
  for (const look of looks) {
    for (const cell of Object.values(look.cells)) {
      const color = cell?.color;
      if (color && !known.has(color.hex.toUpperCase())) {
        known.add(color.hex.toUpperCase());
        palette.push({ name: color.name, hex: color.hex.toUpperCase() });
      }
    }
  }
  return palette;
}

/** Fittings and material quantities per look number of a project. */
export function looksInUse(t: Tables, owner: Profile, projectId: UUID): LookInUse[] {
  const byLook = new Map<number, LookInUse>();
  const entry = (no: number) => {
    const found = byLook.get(no) ?? { look_no: no, fittings: 0, materials: 0 };
    byLook.set(no, found);
    return found;
  };
  for (const fitting of t.fittings) {
    if (fitting.project_id === projectId && fitting.owner_id === owner.id) entry(fitting.look_no).fittings += 1;
  }
  for (const material of t.materials) {
    if (material.project_id !== projectId || material.owner_id !== owner.id) continue;
    for (const [key, qty] of Object.entries(material.qty_per_look ?? {})) {
      const no = Number(key);
      if (Number.isInteger(no) && no >= 1 && typeof qty === "number" && qty > 0) entry(no).materials += 1;
    }
  }
  return [...byLook.values()].sort((a, b) => a.look_no - b.look_no);
}

/** The stage a Range Critic note goes to: the one the Range Planner belongs to (never the Brief, which holds the brief). */
export function notesStageOf(t: Tables, project: Project): { label: string } | null {
  const stage = toolStageOf(t, project, "range_planner");
  return stage && stage.key !== "brief" ? { label: stage.label } : null;
}

/** null when the project is not the student's. */
export function rangePlannerView(t: Tables, owner: Profile, projectId: string): RangePlannerView | null {
  const project = ownProjectOrNull(t, owner, projectId);
  if (!project) return null;
  const stored = t.range_plans.find((plan) => plan.project_id === project.id && plan.owner_id === owner.id) ?? null;
  const looks = stored ? sanitizeLooks(stored.looks) : [];
  const materials = t.materials.filter((material) => material.project_id === project.id && material.owner_id === owner.id);
  const projectPictures = t.items.filter(
    (item) =>
      item.owner_id === owner.id &&
      item.kind === "image" &&
      t.project_items.some((link) => link.project_id === project.id && link.item_id === item.id),
  );
  const basePalette = project.palette.length > 0 ? project.palette : palettePulledFrom(projectPictures);

  return {
    project: toolPageProject(t, project, "range_planner"),
    plan: stored ? { looks, updatedAt: stored.updated_at } : null,
    palette: rangePalette(basePalette, looks),
    fabrics: fabricChoices(materials),
    materials: materials.map((material) => ({ id: material.id, name: material.name })),
    sketches: toolPictures(t, owner, project.id, SKETCH_STAGE),
    looksInUse: looksInUse(t, owner, project.id),
    notesStage: notesStageOf(t, project),
    links: projectToolLinks(project.id),
  };
}

export async function getRangePlanner(projectId: string): Promise<RangePlannerView | null> {
  const { t, owner } = await getStudioSession();
  return rangePlannerView(t, owner, projectId);
}
