import { sourceCaption } from "../captions";
import { canPublish, craftChecks } from "../crafts/checks";
import type { CraftDoc } from "../crafts/types";
import { publicCraftDoc, type PublicCraftDoc } from "../crafts/view";
import { templateStageOf, type ToolId } from "../disciplines";
import { fileHref } from "../files";
import { partnersFor } from "../print/partners";
import type { PartnerType, PrintPartner } from "../print/types";
import { countedStages, currentStage } from "../progress";
import { readTables } from "../store/db";
import type { Tables } from "../store/tables";
import { workbenchHref } from "../studio-nav";
import type { Hex, Item, ItemKind, PaletteColor, Profile, Project, ProjectStage, StageKey, UUID } from "../types";
import { currentStudentUsername } from "./persona";
import { altOf, studentOf, type StudioProjectRef } from "./studio";

// What every toolkit screen reads (docs/SCREENS.md §15–26), so the builders' own data views
// (src/lib/data/<area>.ts) share one way to pick a project, name its stage, list the student's
// pictures and read their rows. Pure builders over the tables, tested on the seed, plus
// getStudioSession for the async getters. Public reads (craft studies) keep the publish rules.

/** The tables as stored now, and the signed-in student (a development persona until M4). */
export async function getStudioSession(): Promise<{ t: Tables; owner: Profile }> {
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  return { t, owner: studentOf(t, username) };
}

/**
 * A stored time as a number, for sorting: rows keep their own offsets ("…+05:30" from the
 * seed, "…Z" from the server), so their strings do not sort in time order. A missing or
 * malformed time sorts as the oldest.
 */
function timeOf(value: string | null | undefined): number {
  const time = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/** Newest first by `at`; equal times keep their order. */
const newestFirst = (a: number, b: number) => (a === b ? 0 : b > a ? 1 : -1);

// ---------------------------------------------------------------------------------------
// The tool's project
// ---------------------------------------------------------------------------------------

/** The stage of a project a tool works in: "Stage 5, Repeats, colorways and weaves". */
export interface ToolStageRef {
  key: StageKey;
  label: string;
  /** Its place among the stages that count (skipped ones do not), from 1; null when skipped. */
  number: number | null;
}

/** A project in a tool's project picker. */
export interface ToolProjectOption extends StudioProjectRef {
  discipline: string;
  /** The planned number of looks (projects.look_count). */
  lookCount: number | null;
  published: boolean;
  /** The stage that offers the tool (its template's tools), the current one first; null when none does. */
  stage: ToolStageRef | null;
  /** Whether one of the project's stages offers this tool. */
  offersTool: boolean;
}

function stageRef(stages: readonly ProjectStage[], stage: ProjectStage): ToolStageRef {
  const place = countedStages(stages).findIndex((candidate) => candidate.id === stage.id);
  return { key: stage.stage, label: stage.label, number: place >= 0 ? place + 1 : null };
}

/** The project's stage offering `tool`: the current stage if it does, else the first that does. */
export function toolStageOf(t: Tables, project: Project, tool: ToolId): ToolStageRef | null {
  const stages = t.project_stages.filter((stage) => stage.project_id === project.id).sort((a, b) => a.position - b.position);
  const offering = stages.filter((stage) => templateStageOf(project.discipline, stage.stage)?.tools.includes(tool));
  if (offering.length === 0) return null;
  const current = currentStage(stages);
  return stageRef(stages, offering.find((stage) => stage.id === current?.id) ?? offering[0]);
}

/**
 * The student's active projects for a tool's picker, in their order (the lead first), each
 * with the stage that offers the tool.
 */
export function toolProjects(t: Tables, owner: Profile, tool: ToolId): ToolProjectOption[] {
  return t.projects
    .filter((project) => project.owner_id === owner.id && project.status === "active")
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((project) => {
      const stage = toolStageOf(t, project, tool);
      return {
        id: project.id,
        title: project.title,
        color: project.color,
        palette: project.palette,
        href: workbenchHref(project.id),
        discipline: project.discipline,
        lookCount: project.look_count,
        published: project.published_at !== null,
        stage,
        offersTool: stage !== null,
      };
    });
}

/**
 * The project a tool opens on: the one asked for (?project=), else the first whose stages
 * offer the tool, else the lead project. null when the student has no active project.
 */
export function chooseToolProject<T extends Pick<ToolProjectOption, "id" | "offersTool">>(
  options: readonly T[],
  projectId?: string | null,
): T | null {
  return options.find((option) => option.id === projectId) ?? options.find((option) => option.offersTool) ?? options[0] ?? null;
}

/** The line over a tool's title: "Monsoon, reworked in khadi  |  Stage 5, Repeats, colorways and weaves" (RepeatMaker.dc.html). */
export function toolContextLine(option: Pick<ToolProjectOption, "title" | "stage">): string {
  if (!option.stage) return option.title;
  const place = option.stage.number === null ? option.stage.label : `Stage ${option.stage.number}, ${option.stage.label}`;
  return `${option.title}  |  ${place}`;
}

/** The look count a project's tools work to: the range plan's looks, else the planned number, else 0. */
export function lookCountOf(t: Tables, project: Pick<Project, "id" | "look_count">): number {
  const plan = t.range_plans.find((candidate) => candidate.project_id === project.id);
  return plan ? plan.looks.length : (project.look_count ?? 0);
}

// ---------------------------------------------------------------------------------------
// The student's pictures, for a tool's source pane
// ---------------------------------------------------------------------------------------

/** The tile color of an item without a stored image (as on the Studio's other screens). */
const EMPTY_TILE: Hex = "#E6E8E1";

/** An item in a tool's picker (a motif, a print, sample and fitting photos, a swatch). */
export interface ToolItemOption {
  id: UUID;
  kind: ItemKind;
  /** Its title, or its source caption when it has none. */
  label: string;
  /** The stored image (fileHref), or null for an item without a file. */
  src: string | null;
  color: Hex;
  palette: PaletteColor[];
  /** The student's description, else its title; null when it has neither (decorative). */
  alt: string | null;
  width: number;
  height: number;
  /** Linked to the project asked for; `stage` when it is in that stage (the first one it is in). */
  inProject: boolean;
  stage: StageKey | null;
}

export interface ToolItemsOptions {
  /** Its items first: the stage's, then the rest of the project's, then the Swatchbook's. */
  projectId?: string | null;
  stage?: StageKey | null;
  /** Default: pictures only. */
  kinds?: readonly ItemKind[];
}

/** The student's items for a picker, the project's (and its stage's) first, then newest first. */
export function toolItems(t: Tables, owner: Profile, options: ToolItemsOptions = {}): ToolItemOption[] {
  const kinds = options.kinds ?? ["image"];
  const links = options.projectId ? t.project_items.filter((link) => link.project_id === options.projectId) : [];
  const rank = (item: Item): number => {
    const own = links.filter((link) => link.item_id === item.id);
    if (own.length === 0) return 2;
    return options.stage && own.some((link) => link.stage === options.stage) ? 0 : 1;
  };
  return t.items
    .filter((item) => item.owner_id === owner.id && kinds.includes(item.kind))
    .sort((a, b) => rank(a) - rank(b) || newestFirst(timeOf(a.created_at), timeOf(b.created_at)))
    .map((item) => {
      const own = links.filter((link) => link.item_id === item.id);
      return {
        id: item.id,
        kind: item.kind,
        label: item.title ?? sourceCaption(item),
        src: fileHref(item.storage_path),
        color: item.palette[0]?.hex ?? EMPTY_TILE,
        palette: item.palette,
        alt: altOf(item),
        width: item.width,
        height: item.height,
        inProject: own.length > 0,
        stage: (options.stage && own.some((link) => link.stage === options.stage) ? options.stage : null) ?? own.find((link) => link.stage)?.stage ?? null,
      };
    });
}

// ---------------------------------------------------------------------------------------
// The student's rows
// ---------------------------------------------------------------------------------------

/** The toolkit tables whose rows belong to a student. */
export type ToolRowTable =
  | "repeats"
  | "colorways"
  | "weave_drafts"
  | "samples"
  | "craft_docs"
  | "range_plans"
  | "materials"
  | "fittings"
  | "print_exports";

/**
 * The student's rows of a toolkit table, on one project when `projectId` is given: newest
 * first where rows have a date (updated_at, else created_at), in stored order otherwise.
 */
export function ownToolRows<K extends ToolRowTable>(t: Tables, owner: Profile, table: K, projectId?: string | null): Tables[K] {
  const rows = (t[table] as Tables[ToolRowTable][number][]).filter(
    (row) => row.owner_id === owner.id && (projectId === undefined || projectId === null || row.project_id === projectId),
  );
  const dated = (row: object): number => {
    const record = row as { updated_at?: string; created_at?: string };
    return timeOf(record.updated_at ?? record.created_at);
  };
  return [...rows].sort((a, b) => newestFirst(dated(a), dated(b))) as Tables[K];
}

/** Print partners for the handoff: the active ones of the type (in the city when given), else the placeholders. */
export function printPartnerOptions(t: Tables, type: PartnerType, city?: string): PrintPartner[] {
  return partnersFor(t.print_partners, type, city);
}

// ---------------------------------------------------------------------------------------
// Public reads
// ---------------------------------------------------------------------------------------

/**
 * A published project's craft studies as public pages may show them: only studies that pass
 * the publish checks (no placeholders, credits written, no hidden names; canPublish), each
 * through publicCraftDoc, so artisans without recorded consent never appear. [] for a
 * project that is not published.
 */
export function publicCraftDocs(t: Tables, project: Pick<Project, "id" | "published_at">): PublicCraftDoc[] {
  if (project.published_at === null) return [];
  return t.craft_docs
    .filter((doc: CraftDoc) => doc.project_id === project.id && canPublish(craftChecks(doc)))
    .sort((a, b) => newestFirst(timeOf(b.created_at), timeOf(a.created_at)))
    .map(publicCraftDoc);
}
