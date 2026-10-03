import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { studentOwnText } from "../ai/assistant-notes";
import { assetLabel } from "../asset-label";
import { itemLabel, savedFromCaption, savedFromLine, sourceCaption } from "../captions";
import { firstName, shortDate, STUDIO_TIME_ZONE } from "../dates";
import { disciplineLabel, templateFor, templateStageOf, type ToolId } from "../disciplines";
import { fileHref } from "../files";
import { garmentFor } from "../garment";
import { collectionTotal, formatAmount } from "../materials/totals";
import type { Material } from "../materials/types";
import { palettePulledFrom } from "../palette";
import { countedStages, currentStage, projectProgress } from "../progress";
import { checklistOf, moodPaletteOf, SOMEDAY_TAG } from "../store/edits";
import { projectFootprint, type ProjectFootprint } from "../store/edits-delete";
import { ALWAYS_ON } from "../store/edits-stages";
import type { Tables } from "../store/tables";
import { techPackHref, workbenchHref } from "../studio-nav";
import { TOOLS } from "../tools";
import { colorClusters, tableCardSize, tagOptions, type ColorCluster } from "../swatchbook";
import type {
  AssetStatus,
  ChecklistItem,
  DateString,
  Hex,
  Item,
  ItemKind,
  ItemSource,
  PaletteColor,
  Profile,
  Project,
  ProjectStage,
  ProjectStatus,
  StageKey,
  TechPack,
  TemplateId,
  UUID,
} from "../types";
import { comingUpView, type ComingUpView } from "./coming-up";
import { todayFrontRow, type TodayFrontRowView } from "./front-row";
import { studioSession } from "./session";

// What the Studio screens read, for the signed-in student: any student in the store until M4
// (src/lib/data/persona.ts, src/lib/data/session.ts). The rows come from the local store
// (src/lib/store, L0), from M4 Supabase, and the screens do not change. Each screen has a pure
// builder that takes the tables and the student (tested on the seed and on a new student),
// and an async getter that reads the store and calls it. Each project's stages are its own
// rows, copied from its discipline's template (src/lib/disciplines): nothing here assumes
// seven, and nothing here knows the prototype's students or projects. Edits go through the
// server actions in src/app/studio/*actions.ts.

export { studentOf } from "./session";
export { assetLabel } from "../asset-label";
export { palettePulledFrom } from "../palette";
export type { ComingUpView } from "./coming-up";
export type { FrontRowPeriod } from "./front-row";

/** The tables as stored now, and the signed-in student. */
const session = studioSession;

// ---------------------------------------------------------------------------------------
// Shared views
// ---------------------------------------------------------------------------------------

export interface StudioUserView {
  fullName: string;
  firstName: string;
  username: string;
  /** The discipline key ("textile_design"): picks the sidebar's tools. */
  discipline: string;
  /** "Textile design, final year" (StudioNav.dc.html v2, under the logo). */
  disciplineLine: string;
  /** The sidebar avatar's fill (StudioNav.dc.html:29): the color of the student's lead project. */
  avatarColor: Hex;
  portfolioHref: string;
}

/** A project as the Studio refers to it: sidebar drop targets, selects, the command bar. */
export interface StudioProjectRef {
  id: UUID;
  title: string;
  color: Hex;
  palette: PaletteColor[];
  href: string;
}

/** A project row on Today and the Workbench list. */
export interface ProjectRowView extends StudioProjectRef {
  /** "Stage 6 of 7, tech pack", or "All stages done". */
  stageText: string;
  /** 0–1, for the Tape (src/lib/progress.ts). */
  progress: number;
  /** Mono meta parts, joined with "  |  ": "5 references", "6 looks", "due Oct 14". */
  meta: string[];
  published: boolean;
  /** The public project page, when published. */
  publicHref: string | null;
  techPackHref: string;
}

/** A picture in the Studio: the stored image, or a neutral tile in its first color for an item without a file. */
export interface StudioPictureView {
  id: UUID;
  kind: ItemKind;
  /** The stored image (fileHref), or null for an item without a file (the seed's, a link or a note). */
  src: string | null;
  /** The background-removed copy (items.cutout_path), for the portfolio's surfaces; null when there is none. */
  cutoutSrc: string | null;
  color: Hex;
  /** Always null: pictures never get a drawn garment flat (kept for the screens' props). */
  garment: Garment | null;
  /** The item title, else "Picture, Oct 3" for an unnamed upload, else its source caption (itemLabel). */
  label: string;
  /** What the picture shows, for its alt: the student's description, else its title; null when it has neither. */
  alt: string | null;
  width: number;
  height: number;
}

/** The tile color of an item without a stored image, and behind one while it loads. */
const EMPTY_TILE: Hex = "#E6E8E1";

/** An item's description for its alt text: alt_text, else its title (docs/BUILD_PLAN.md, M5). */
export function altOf(item: Pick<Item, "alt_text" | "title">): string | null {
  return item.alt_text?.trim() || item.title?.trim() || null;
}

/** The address an item was saved from, when it is a web page the student can open. */
export function sourceHrefOf(item: Pick<Item, "url">): string | null {
  if (!item.url) return null;
  try {
    const url = new URL(item.url);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** "pinterest.com" for a saved address, without "www."; null without one. */
function siteOf(item: Pick<Item, "url">): string | null {
  const href = sourceHrefOf(item);
  return href ? new URL(href).hostname.replace(/^www\./, "") : null;
}

/** A picture whose colors have not been read yet: the browser reads them and saves them (saveItemPalettes). */
function needsPalette(item: Item): boolean {
  return item.kind === "image" && item.storage_path !== null && item.palette.length === 0;
}

function stagesOf(t: Tables, projectId: UUID): ProjectStage[] {
  return t.project_stages
    .filter((stage) => stage.project_id === projectId)
    .sort((a, b) => a.position - b.position);
}

function itemsByIds(t: Tables, ids: UUID[]): Item[] {
  return ids.flatMap((id) => t.items.find((item) => item.id === id) ?? []);
}

function ownProjects(t: Tables, owner: Profile): Project[] {
  return t.projects
    .filter((project) => project.owner_id === owner.id)
    .sort((a, b) => a.sort_order - b.sort_order);
}

function activeProjects(t: Tables, owner: Profile): Project[] {
  return ownProjects(t, owner).filter((project) => project.status === "active");
}

function refOf(project: Project): StudioProjectRef {
  return {
    id: project.id,
    title: project.title,
    color: project.color,
    palette: project.palette,
    href: workbenchHref(project.id),
  };
}

/** Unique items linked to a project (the references strip and every stage). */
function projectItemIds(t: Tables, projectId: UUID, stage?: StageKey | null): UUID[] {
  const ids = t.project_items
    .filter((link) => link.project_id === projectId && (stage === undefined || link.stage === stage))
    .sort((a, b) => a.position - b.position)
    .map((link) => link.item_id);
  return [...new Set(ids)];
}

function pictureOf(item: Item): StudioPictureView {
  return {
    id: item.id,
    kind: item.kind,
    src: fileHref(item.storage_path),
    cutoutSrc: fileHref(item.cutout_path),
    color: item.palette[0]?.hex ?? EMPTY_TILE,
    garment: null,
    label: itemLabel(item),
    alt: altOf(item),
    width: item.width,
    height: item.height,
  };
}

/**
 * How a stage's name reads inside a sentence ("Stage 3 of 8, mood and color"): lowercased when
 * it is still its template's name, as the student wrote it otherwise ("Bagru visit").
 */
export function stagePhrase(label: string, templateLabel: string | null): string {
  return templateLabel !== null && label === templateLabel ? label.toLowerCase() : label;
}

/** "Stage 7 of 8, application": the place among the stages that count (skipped ones do not). */
function stageText(project: Project, stages: ProjectStage[]): string {
  const counted = countedStages(stages);
  const current = currentStage(stages);
  if (!current) return counted.length > 0 ? "All stages done" : "Not started";
  const place = counted.findIndex((stage) => stage.id === current.id) + 1;
  const template = current.is_custom ? null : (templateStageOf(project.discipline, current.stage)?.label ?? null);
  return `Stage ${place} of ${counted.length}, ${stagePhrase(current.label, template)}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function rowOf(t: Tables, project: Project, owner: Profile): ProjectRowView {
  const stages = stagesOf(t, project.id);
  const references = projectItemIds(t, project.id, null).length;
  const meta = [plural(references, "reference", "references")];
  // The looks planned in Project details, else the range plan's (round 3 DECISIONS, M6).
  const looks = project.look_count ?? (t.range_plans.find((plan) => plan.project_id === project.id)?.looks.length || null);
  if (looks) meta.push(plural(looks, "look", "looks"));
  if (project.due_date) meta.push(`due ${shortDate(project.due_date)}`);
  return {
    ...refOf(project),
    stageText: stageText(project, stages),
    progress: projectProgress(stages),
    meta,
    published: project.published_at !== null,
    publicHref: project.published_at ? `/${owner.username}/${project.slug}` : null,
    techPackHref: techPackHref(project.id),
  };
}

function userOf(t: Tables, profile: Profile): StudioUserView {
  const label = disciplineLabel(profile.discipline);
  return {
    fullName: profile.full_name,
    firstName: firstName(profile.full_name),
    username: profile.username,
    discipline: profile.discipline,
    disciplineLine: profile.year.trim() ? `${label}, ${profile.year.trim().toLowerCase()}` : label,
    avatarColor: ownProjects(t, profile)[0]?.color ?? "#2E3A87",
    portfolioHref: `/${profile.username}`,
  };
}

// ---------------------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------------------

export interface StudioShellView {
  user: StudioUserView;
  /** Active projects: sidebar drop targets, the accent, the command bar's "Open" commands. */
  projects: StudioProjectRef[];
}

export function shellView(t: Tables, owner: Profile): StudioShellView {
  return { user: userOf(t, owner), projects: activeProjects(t, owner).map(refOf) };
}

export async function getStudioShell(): Promise<StudioShellView> {
  const { t, owner } = await session();
  return shellView(t, owner);
}

// ---------------------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------------------

export interface SavedTileView {
  id: UUID;
  /** The stored image, or null for an item without a file. */
  src: string | null;
  color: Hex;
  garment: Garment | null;
  /** "From camera", "From Instagram" (savedFromCaption); a tool's picture, "From Repeat Maker". */
  caption: string;
  title: string | null;
  /**
   * The link's name for screen readers, before the caption: itemLabel (its title, a file
   * name, "Picture, Oct 3"), with the time it was saved when another tile has the same label.
   */
  label: string;
}

/** An item tagged Someday, for Today's Someday list and the Someday page. */
export interface SomedayItemView {
  id: UUID;
  kind: ItemKind;
  /** itemLabel: its title, "Picture, Oct 3", or its source caption; a note's first words. */
  label: string;
  src: string | null;
  color: Hex;
  /** The item in the Swatchbook. */
  href: string;
}

export interface TodayView {
  user: StudioUserView;
  /** Up to three active projects, the most recently worked on first (newestWorkFirst). */
  projects: ProjectRowView[];
  /**
   * The Front Row card: the lead insight from the rules over the student's real events (the
   * "share your link" insight when nothing fires yet), This week, and the share links.
   */
  frontRow: TodayFrontRowView;
  /** Up to two lines from the last 7 days of events; [] when nothing happened. */
  thisWeek: string[];
  justSaved: SavedTileView[];
  /** The labels of the newest items tagged Someday, at most 2 (Studio.dc.html:90-93). */
  someday: string[];
  /** Every item tagged Someday, newest first. */
  somedayItems: SomedayItemView[];
  /** No data source yet (no opportunities table): always [], the screen says so plainly. */
  opportunities: string[];
  /** From today on: calendar entries and active projects' due dates (src/lib/data/coming-up.ts). */
  comingUp: ComingUpView[];
}

export async function getToday(): Promise<TodayView> {
  const { t, owner } = await session();
  return todayView(t, owner, new Date());
}

/** The student's items tagged Someday, newest first. */
export function somedayItemsOf(t: Tables, owner: Profile): SomedayItemView[] {
  return t.items
    .filter((item) => item.owner_id === owner.id && item.tags.includes(SOMEDAY_TAG))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.kind === "note" && !item.title?.trim() && item.note ? noteExcerpt(item.note) : itemLabel(item),
      src: fileHref(item.storage_path),
      color: item.palette[0]?.hex ?? EMPTY_TILE,
      href: `/studio/swatchbook?item=${encodeURIComponent(item.id)}`,
    }));
}

/** A note's first line, at most 80 characters, cut at a word. */
function noteExcerpt(note: string): string {
  const line = note.trim().split("\n")[0].trim();
  if (line.length <= 80) return line;
  const cut = line.slice(0, 80);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : 80).trim()}...`;
}

/** Today's projects: the most recently worked on first (any edit touches updated_at), then the newest. */
function newestWorkFirst(a: Project, b: Project): number {
  return b.updated_at.localeCompare(a.updated_at) || b.created_at.localeCompare(a.created_at) || a.sort_order - b.sort_order;
}

/**
 * The tool that made a picture, by item id: a repeat's tile, a colorway's recolor. They are
 * saved as uploads, so this is what tells them from the student's own.
 */
function toolOutputs(t: Tables): Map<UUID, string> {
  const made = new Map<UUID, string>();
  for (const row of t.repeats) if (row.output_item_id) made.set(row.output_item_id, TOOLS.repeat_maker.label);
  for (const row of t.colorways) if (row.output_item_id) made.set(row.output_item_id, TOOLS.colorway_studio.label);
  return made;
}

/** "4:12 pm", the time a picture was saved, in India. */
function savedTime(createdAt: string): string {
  const time = new Date(createdAt);
  if (Number.isNaN(time.getTime())) return "";
  return time
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: STUDIO_TIME_ZONE })
    .toLowerCase();
}

/**
 * itemLabel for each item, so links to different items never share a name: a label two
 * items share gets the time each was saved, and one still shared after that its place, "2".
 */
function distinctLabels(items: Item[]): string[] {
  const count = (labels: string[]) =>
    labels.reduce((seen, label) => seen.set(label, (seen.get(label) ?? 0) + 1), new Map<string, number>());
  const base = items.map((item) => itemLabel(item));
  const baseCount = count(base);
  const timed = base.map((label, index) => {
    const time = (baseCount.get(label) ?? 0) > 1 ? savedTime(items[index].created_at) : "";
    return time ? `${label}, ${time}` : label;
  });
  const timedCount = count(timed);
  const place = new Map<string, number>();
  return timed.map((label) => {
    if ((timedCount.get(label) ?? 0) < 2) return label;
    const nth = (place.get(label) ?? 0) + 1;
    place.set(label, nth);
    return `${label}, ${nth}`;
  });
}

export function todayView(t: Tables, owner: Profile, now: Date = new Date()): TodayView {
  const saved = t.items
    .filter((item) => item.owner_id === owner.id && item.kind === "image")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);
  const frontRow = todayFrontRow(t, owner, now);
  const someday = somedayItemsOf(t, owner);

  const madeBy = toolOutputs(t);
  const labels = distinctLabels(saved);

  return {
    user: userOf(t, owner),
    projects: activeProjects(t, owner)
      .sort(newestWorkFirst)
      .slice(0, 3)
      .map((project) => rowOf(t, project, owner)),
    frontRow,
    thisWeek: frontRow.thisWeek,
    justSaved: saved.map((item, index) => {
      const tool = madeBy.get(item.id);
      return {
        id: item.id,
        src: fileHref(item.storage_path),
        color: item.palette[0]?.hex ?? EMPTY_TILE,
        garment: null,
        caption: tool ? `From ${tool}` : savedFromCaption(item),
        title: item.title,
        label: labels[index],
      };
    }),
    someday: someday.slice(0, 2).map((item) => item.label),
    somedayItems: someday,
    opportunities: [],
    comingUp: comingUpView(t, owner, now).entries,
  };
}

// ---------------------------------------------------------------------------------------
// Swatchbook
// ---------------------------------------------------------------------------------------

export interface SwatchItemView {
  id: UUID;
  kind: ItemKind;
  title: string | null;
  note: string | null;
  /** The student's description of the picture (alt_text): its alt, before the title. Images only. */
  altText: string | null;
  /** Where it was saved from (upload, camera, share_sheet, pinterest, instagram, web). */
  source: ItemSource;
  /** Mono provenance caption: "Camera, Fort Kochi". */
  caption: string;
  /** Its name (itemLabel): the title, an upload's file name, else "Picture, Oct 3"; never "Upload". */
  label: string;
  /** "Saved from your camera, Fort Kochi" (Swatchbook.dc.html:80). */
  savedFrom: string;
  /** The page it was saved from (a pin, a post, a site), to open in a new tab; null when there is none. */
  sourceHref: string | null;
  /**
   * That page's host, "pinterest.com": what a link without a picture shows. Not SavedItem.site
   * (src/app/studio/actions.ts), the platform's name ("Pinterest") for the capture sheet.
   */
  site: string | null;
  /** palette[0]: the tile color for an item without a stored image, and behind one while it loads. */
  color: Hex;
  /** The stored image (fileHref), or null for an item without a file (the seed's, a link without its picture). */
  imageSrc: string | null;
  /** The background-removed copy (items.cutout_path), or null. The portfolio's surfaces show it. */
  cutoutSrc: string | null;
  palette: PaletteColor[];
  /**
   * A stored picture whose colors have not been read (saved by the share target, from a
   * link, or when the read timed out): the Swatchbook reads it when idle and saves it with
   * saveItemPalettes (readPalettes in src/lib/image-prep.ts).
   */
  needsPalette: boolean;
  tags: string[];
  /** Outline flat for a sketch scan (Swatchbook.dc.html:63). */
  sketch: Garment | null;
  /** The card's image block on the cutting table, in px: a sixth of the image size, scaled to fit 270 x 340 (tableCardSize). */
  tableWidth: number;
  tableHeight: number;
  /** Cutting table position; items never placed get a first placement right of the others. */
  x: number;
  y: number;
  rotation: number;
  /** Projects that already reference it. */
  projectIds: UUID[];
  created_at: string;
}

export interface SwatchbookView {
  items: SwatchItemView[];
  clusters: ColorCluster[];
  tags: string[];
  /** For "Add to project": the active projects. "Someday" is added by the screen. */
  projects: StudioProjectRef[];
}

/**
 * Where an item that was never placed lands the first time: a loose grid right of the
 * mockup's cards. Cells are 310 x 390, room for the largest card (a 1600 x 2000 photo is
 * 267 x 333 on the table, plus its padding and caption) with a gap. Five to a row, so the
 * rows run off to the right, where the pane edge cuts them as a cue to pan, and two rows
 * hold them all: on a 1440 x 1000 screen at the default zoom the second row ends just above
 * the zoom controls and the drag hint, and no card starts in that band.
 */
function firstPlacement(index: number, id: UUID): { x: number; y: number; rotation: number } {
  const hash = [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 997, 7);
  const column = index % 5;
  const row = Math.floor(index / 5);
  return {
    x: 720 + column * 310 + (hash % 16),
    y: 40 + row * 390 + (hash % 16),
    // A slight tilt between -2.5 and 2 degrees (DESIGN_SYSTEM.md, Swatch card).
    rotation: ((hash % 46) - 25) / 10,
  };
}

export async function getSwatchbook(): Promise<SwatchbookView> {
  const { t, owner } = await session();
  return swatchbookView(t, owner);
}

export function swatchbookView(t: Tables, owner: Profile): SwatchbookView {
  const own = t.items
    .filter((item) => item.owner_id === owner.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  let unplaced = 0;
  const madeBy = toolOutputs(t);

  const views = own.map((item): SwatchItemView => {
    const tool = madeBy.get(item.id);
    const placed =
      item.canvas_x !== null && item.canvas_y !== null
        ? { x: item.canvas_x, y: item.canvas_y, rotation: item.canvas_rotation ?? 0 }
        : firstPlacement(unplaced++, item.id);
    return {
      id: item.id,
      kind: item.kind,
      title: item.title,
      note: item.note,
      altText: item.kind === "image" ? (item.alt_text ?? null) : null,
      source: item.source,
      // A tool's picture says which tool made it ("Repeat Maker"), never "Uploaded".
      caption: tool ?? sourceCaption(item),
      label: itemLabel(item),
      savedFrom: tool ? `Made in ${tool}` : savedFromLine(item),
      sourceHref: sourceHrefOf(item),
      site: siteOf(item),
      color: item.palette[0]?.hex ?? EMPTY_TILE,
      imageSrc: fileHref(item.storage_path),
      cutoutSrc: fileHref(item.cutout_path),
      palette: item.palette,
      needsPalette: needsPalette(item),
      tags: item.tags,
      sketch: null,
      ...tableCardSize(item.width, item.height),
      ...placed,
      projectIds: [
        ...new Set(t.project_items.filter((link) => link.item_id === item.id).map((link) => link.project_id)),
      ],
      created_at: item.created_at,
    };
  });

  return {
    items: views,
    clusters: colorClusters(own),
    tags: tagOptions(own),
    projects: activeProjects(t, owner).map(refOf),
  };
}

// ---------------------------------------------------------------------------------------
// Share page (/share-target)
// ---------------------------------------------------------------------------------------

/** An item the share target just saved, as the share page shows it. */
export interface SharedItemView {
  id: UUID;
  kind: ItemKind;
  title: string | null;
  note: string | null;
  altText: string | null;
  source: ItemSource;
  /** "Pinterest, The Indian Ethnic Co." */
  caption: string;
  /** "Saved from Pinterest, The Indian Ethnic Co." */
  savedFrom: string;
  sourceHref: string | null;
  site: string | null;
  /** The stored picture; null for a note or a link saved without its picture. */
  imageSrc: string | null;
  color: Hex;
  palette: PaletteColor[];
  /** A picture whose colors the page reads and saves (saveItemPalettes). */
  needsPalette: boolean;
  width: number;
  height: number;
  tags: string[];
  /** Projects it is in already. */
  projectIds: UUID[];
}

export interface ShareView {
  /** The student's own items among the ids asked for, in that order; others' and unknown ids are left out. */
  items: SharedItemView[];
  /** "Save to": the active projects. "Swatchbook only" and "Someday" are added by the page. */
  projects: StudioProjectRef[];
}

export async function getShareView(itemIds: readonly string[]): Promise<ShareView> {
  const { t, owner } = await session();
  return shareView(t, owner, itemIds);
}

export function shareView(t: Tables, owner: Profile, itemIds: readonly string[]): ShareView {
  const items = [...new Set(itemIds)].flatMap((id): SharedItemView[] => {
    const item = t.items.find((candidate) => candidate.id === id && candidate.owner_id === owner.id);
    if (!item) return [];
    return [
      {
        id: item.id,
        kind: item.kind,
        title: item.title,
        note: item.note,
        altText: item.kind === "image" ? (item.alt_text ?? null) : null,
        source: item.source,
        caption: sourceCaption(item),
        savedFrom: savedFromLine(item),
        sourceHref: sourceHrefOf(item),
        site: siteOf(item),
        imageSrc: fileHref(item.storage_path),
        color: item.palette[0]?.hex ?? EMPTY_TILE,
        palette: item.palette,
        needsPalette: needsPalette(item),
        width: item.width,
        height: item.height,
        tags: item.tags,
        projectIds: [
          ...new Set(t.project_items.filter((link) => link.item_id === item.id).map((link) => link.project_id)),
        ],
      },
    ];
  });
  return { items, projects: activeProjects(t, owner).map(refOf) };
}

// ---------------------------------------------------------------------------------------
// Workbench
// ---------------------------------------------------------------------------------------

export interface WorkbenchListView {
  /** In progress, in portfolio order. */
  active: ProjectRowView[];
  /** Finished (archived) projects, published or not, the most recently changed first. */
  finished: ProjectRowView[];
}

export async function getWorkbenchList(): Promise<WorkbenchListView> {
  const { t, owner } = await session();
  return workbenchListView(t, owner);
}

export function workbenchListView(t: Tables, owner: Profile): WorkbenchListView {
  const own = ownProjects(t, owner);
  const row = (project: Project) => rowOf(t, project, owner);
  return {
    active: own.filter((project) => project.status === "active").map(row),
    finished: own
      .filter((project) => project.status === "archived")
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(row),
  };
}

export type StageStatus = "done" | "current" | "upcoming" | "skipped";

/** The hint of a stage the student added (it has no template). */
export const CUSTOM_STAGE_HINT =
  "A stage you added. Add pictures, list what it still needs, and mark it done when it is finished.";

export interface WorkbenchStageView {
  key: StageKey;
  position: number;
  /** "01" to "N" */
  number: string;
  label: string;
  /** The template's name for the stage; null for a stage the student added. */
  templateLabel: string | null;
  status: StageStatus;
  /** "Done", "In progress", "Not started" (Workbench.dc.html:127) or "Skipped". */
  statusLabel: string;
  /** Added by the student (it can be removed; it has no template). */
  isCustom: boolean;
  /** The brief and the final stage: always on, never skipped or removed, fixed first and last. */
  alwaysOn: boolean;
  canSkip: boolean;
  canDelete: boolean;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  /** The tools this stage offers (its template's; none for a custom stage). */
  tools: ToolId[];
  /** The stage that shows the project's named palette (the template's mood board stage). */
  showsPalette: boolean;
  /** The stage whose tools include the tech pack builder: it shows the tech pack's flat. */
  techPackStage: boolean;
  /** Custom chapter title, if any. */
  title: string | null;
  /** The stage's text: the Brief's text, every other stage's notes (shown by its own text block). */
  body: string | null;
  /** The blocks of `body` the Assistant wrote (ProjectStage.assistant_notes), word for word. */
  assistantNotes: string[];
  /** The panel's hint: the template's guidance for the stage, or the custom stage hint. Never the body. */
  hint: string;
  completedAt: string | null;
  /** The stage's own checklist, or its template's starting list while it has none and is not done. */
  checklist: ChecklistItem[];
  /** The pictures in the stage, in order (the final stage's first is the cover). */
  pictures: StudioPictureView[];
  /** Links and notes linked to the stage (a research "link only" save): small cards under the pictures. */
  links: StudioPictureView[];
}

export interface MadeFromView {
  id: string;
  /** "Monsoon, Reel 10 s" for a saved motion ad: its text, format and length. */
  label: string;
  /** "Ready", "Rendering", "Failed", or for the portfolio PDF "After publish" until the project is published. */
  status: "Ready" | "Rendering" | "After publish" | "Failed";
  /** The video file when there is one, else the tool that makes it. */
  href: string;
  /** Whether "Remove" can delete it (a generated asset; not the portfolio PDF, which is made from the page). */
  removable: boolean;
}

/** A fabric or trim on the Workbench's Materials panel (Workbench.dc.html:88-90). */
export interface WorkbenchMaterialView {
  id: UUID;
  /** "Khadi, 60s count. Supplier in Tiruppur" (materialLabel). */
  label: string;
  /** Its swatch photo, else the swatch's color; null without a swatch (a neutral tile). */
  swatch: { src: string | null; color: Hex | null } | null;
}

export interface WorkbenchMaterialsView {
  /** The first MATERIALS_SHOWN of the project's fabrics and trims, as Fabric and trims lists them. */
  rows: WorkbenchMaterialView[];
  /** How many the project has in all. */
  count: number;
  /** "₹9,566", what the priced quantities cost; null while nothing is priced and used in a look. */
  costLabel: string | null;
  /** The project's Fabric and trims. */
  href: string;
}

/** How many materials the Workbench panel lists; the rest are in Fabric and trims. */
export const MATERIALS_SHOWN = 4;

/**
 * A material as the Workbench panel writes it: its name, then who sells it and where,
 * "Khadi, 60s count. Supplier in Tiruppur" (Workbench.dc.html:89), "Denim 10oz. Arvind,
 * Ahmedabad", or the name alone.
 */
export function materialLabel(material: Pick<Material, "name" | "supplier" | "city">): string {
  const name = material.name.trim().replace(/\.+$/, "") || "Unnamed material";
  const supplier = material.supplier?.trim();
  const city = material.city?.trim();
  const where = supplier && city ? `${supplier}, ${city}` : supplier || (city ? `Supplier in ${city}` : "");
  return where ? `${name}. ${where}` : name;
}

/** The Materials panel: the project's own fabrics and trims (the materials table). */
export function workbenchMaterials(t: Tables, owner: Profile, projectId: UUID): WorkbenchMaterialsView {
  const materials = t.materials.filter((material) => material.project_id === projectId && material.owner_id === owner.id);
  const cost = collectionTotal(materials).cost;
  return {
    rows: materials.slice(0, MATERIALS_SHOWN).map((material) => {
      const swatch = material.swatch_item_id
        ? t.items.find((item) => item.id === material.swatch_item_id && item.owner_id === owner.id)
        : undefined;
      return {
        id: material.id,
        label: materialLabel(material),
        swatch: swatch ? { src: fileHref(swatch.storage_path), color: swatch.palette[0]?.hex ?? null } : null,
      };
    }),
    count: materials.length,
    costLabel: cost > 0 ? `₹${formatAmount(cost)}` : null,
    href: TOOLS.materials_tracker.href(projectId),
  };
}

/** An item in the Workbench's Swatchbook picker ("Add from Swatchbook"). */
export interface PickerItemView {
  id: UUID;
  kind: ItemKind;
  src: string | null;
  color: Hex;
  label: string;
  alt: string | null;
  /** A note's first 140 characters; null for pictures and links. */
  note: string | null;
  /** Lowercased words to search: label, note, tags, palette names, source caption. */
  search: string;
  /** In this project's references. */
  inReferences: boolean;
  /** The stages of this project it is in. */
  stages: StageKey[];
  createdAt: string;
}

export interface WorkbenchProjectView {
  project: StudioProjectRef & {
    description: string;
    slug: string;
    template: TemplateId;
    dueDate: DateString | null;
    lookCount: number | null;
    published: boolean;
    status: ProjectStatus;
    /** status archived: listed under Finished; its tools stay closed except the tech pack. */
    finished: boolean;
    /** "/aditirao/monsoon/preview": the owner-only preview of the portfolio page, published or not. */
    previewHref: string;
    /** "/aditirao/monsoon": the public page's path, to copy (live only while published). */
    publicPath: string;
    showAiLog: boolean;
  };
  stages: WorkbenchStageView[];
  /** The stage selected when the page opens: the current one, or Final looks when all are done. */
  initialStage: StageKey;
  progress: number;
  references: StudioPictureView[];
  /** The colors of the mood board stage's pictures (palettePulledFrom), for "Use as the project palette"; [] without any. */
  moodPalette: PaletteColor[];
  /** Every item of the student's, newest first, for "Add from Swatchbook". */
  picker: PickerItemView[];
  /** What deleting the project takes with it, for the confirm. */
  footprint: ProjectFootprint;
  /** Generated assets (motion ads, reels) and the portfolio PDF. */
  madeFrom: MadeFromView[];
  materials: WorkbenchMaterialsView;
  /** The tech pack's look, for the Tech pack stage's flat preview (the flat drawn for its garment). */
  techPack: { lookName: string; garment: Garment } | null;
  techPackHref: string;
  /** The public page, the "View page" link after publishing. */
  publicHref: string;
  /** Publishing needs a Brief and a Final look (docs/SCREENS.md §6). Labels of what is missing. */
  missingToPublish: string[];
}

const ASSET_STATUS: Record<AssetStatus, MadeFromView["status"]> = {
  ready: "Ready",
  rendering: "Rendering",
  failed: "Failed",
};

/**
 * The Workbench's stages: the project's own rows in order (skipped ones included, marked),
 * each with its template stage's tools, hint and starting checklist (none for a custom stage).
 */
function stageViews(t: Tables, project: Project): WorkbenchStageView[] {
  const { discipline } = project;
  const stages = stagesOf(t, project.id);
  const current = currentStage(stages);
  const last = stages.length - 1;
  return stages.map((stage, index) => {
    const key = stage.stage;
    const template = stage.is_custom ? undefined : templateStageOf(discipline, key);
    const done = Boolean(stage.completed_at);
    const status: StageStatus = stage.skipped_at
      ? "skipped"
      : done
        ? "done"
        : current?.id === stage.id
          ? "current"
          : "upcoming";
    const linked = itemsByIds(t, projectItemIds(t, project.id, key));
    const tools = [...(template?.tools ?? [])];
    const alwaysOn = ALWAYS_ON.includes(key);
    const neighbour = (offset: number) => stages[index + offset];
    return {
      key,
      position: stage.position,
      number: String(stage.position).padStart(2, "0"),
      label: stage.label,
      templateLabel: template?.label ?? null,
      status,
      statusLabel: { done: "Done", current: "In progress", upcoming: "Not started", skipped: "Skipped" }[status],
      isCustom: stage.is_custom,
      alwaysOn,
      canSkip: !alwaysOn,
      canDelete: stage.is_custom && !alwaysOn,
      canMoveEarlier: !alwaysOn && index > 0 && neighbour(-1)?.stage !== "brief",
      canMoveLater: !alwaysOn && index < last && neighbour(1)?.stage !== "final",
      tools,
      showsPalette: template?.showsPalette ?? false,
      techPackStage: tools.includes("tech_pack"),
      title: stage.title,
      body: stage.body,
      assistantNotes: (stage.assistant_notes ?? []).map((note) => note.text),
      hint: template?.hint ?? (stage.is_custom ? CUSTOM_STAGE_HINT : ""),
      completedAt: stage.completed_at,
      checklist: checklistOf(project, stage),
      pictures: linked.filter((item) => item.kind === "image").map((item) => pictureOf(item)),
      links: linked.filter((item) => item.kind !== "image").map((item) => pictureOf(item)),
    };
  });
}

function missingToPublish(stages: WorkbenchStageView[]): string[] {
  const brief = stages.find((stage) => stage.key === "brief");
  const final = stages.find((stage) => stage.key === "final");
  const missing: string[] = [];
  if (!brief?.body) missing.push("Brief");
  if (!final || final.pictures.length === 0) missing.push("Final looks");
  return missing;
}

/** "Add from Swatchbook": every item of the student's, newest first, with where it is in this project. */
function pickerOf(t: Tables, owner: Profile, project: Project): PickerItemView[] {
  const links = t.project_items.filter((link) => link.project_id === project.id);
  return t.items
    .filter((item) => item.owner_id === owner.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((item) => {
      const own = links.filter((link) => link.item_id === item.id);
      const label = itemLabel(item);
      return {
        id: item.id,
        kind: item.kind,
        src: fileHref(item.storage_path),
        color: item.palette[0]?.hex ?? EMPTY_TILE,
        label,
        alt: altOf(item),
        note: item.kind === "note" && item.note ? item.note.slice(0, 140) : null,
        search: [label, item.note ?? "", ...item.tags, ...item.palette.map((color) => color.name), sourceCaption(item)].join(" ").toLowerCase(),
        inReferences: own.some((link) => link.stage === null),
        stages: own.flatMap((link) => (link.stage ? [link.stage] : [])),
        createdAt: item.created_at,
      };
    });
}

/** "Made from this project": its generated assets, then the portfolio PDF (made from the published page). */
function madeFromOf(t: Tables, project: Project): MadeFromView[] {
  const madeFrom: MadeFromView[] = t.generated_assets
    .filter((asset) => asset.project_id === project.id && asset.kind !== "pdf")
    .map((asset) => ({
      id: asset.id,
      label: assetLabel(asset),
      status: ASSET_STATUS[asset.status],
      href: fileHref(asset.storage_path) ?? (asset.kind === "reel" ? "/studio/tools/reels" : "/studio/tools/motion-ad"),
      removable: true,
    }));
  if (madeFrom.length > 0 || project.published_at) {
    madeFrom.push({
      id: `pdf-${project.id}`,
      label: "Portfolio PDF",
      status: project.published_at ? "Ready" : "After publish",
      href: `/studio/tools/portfolio-generator?project=${encodeURIComponent(project.id)}`,
      removable: false,
    });
  }
  return madeFrom;
}

export async function getWorkbenchProject(projectId: UUID): Promise<WorkbenchProjectView | null> {
  const { t, owner } = await session();
  return workbenchProjectView(t, owner, projectId);
}

export function workbenchProjectView(t: Tables, owner: Profile, projectId: UUID): WorkbenchProjectView | null {
  const project = ownProjects(t, owner).find((candidate) => candidate.id === projectId);
  if (!project) return null;
  const stages = stagesOf(t, project.id);
  const views = stageViews(t, project);
  const pack = t.tech_packs.find((candidate) => candidate.project_id === project.id);
  const publicPath = `/${owner.username}/${project.slug}`;

  return {
    project: {
      ...refOf(project),
      description: project.description,
      slug: project.slug,
      template: project.template,
      dueDate: project.due_date,
      lookCount: project.look_count,
      published: project.published_at !== null,
      status: project.status,
      finished: project.status === "archived",
      previewHref: `${publicPath}/preview`,
      publicPath,
      showAiLog: project.show_ai_log,
    },
    stages: views,
    initialStage: currentStage(stages)?.stage ?? "final",
    progress: projectProgress(stages),
    references: itemsByIds(t, projectItemIds(t, project.id, null)).map((item) => pictureOf(item)),
    moodPalette: moodPaletteOf(t, project),
    picker: pickerOf(t, owner, project),
    footprint: projectFootprint(t, project),
    madeFrom: madeFromOf(t, project),
    materials: workbenchMaterials(t, owner, project.id),
    techPack: pack ? { lookName: pack.look_name, garment: garmentFor(pack.look_name, project.title, project.description) } : null,
    techPackHref: techPackHref(project.id),
    publicHref: publicPath,
    missingToPublish: missingToPublish(views),
  };
}

// ---------------------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------------------

export interface ToolProjectView extends StudioProjectRef {
  description: string;
  template: TemplateId;
  /** The flat the tools draw for the project when it has no picture: from its words (garmentFor). */
  garment: Garment;
}

function toolProjectOf(project: Project): ToolProjectView {
  return {
    ...refOf(project),
    description: project.description,
    template: project.template,
    garment: garmentFor(project.title, project.description),
  };
}

/** The project a tool opens on: the one asked for, else the lead active project. */
function toolProject(t: Tables, owner: Profile, projectId?: string | null): Project | null {
  const active = activeProjects(t, owner);
  return active.find((project) => project.id === projectId) ?? active[0] ?? null;
}

export interface GeneratorView {
  project: ToolProjectView;
  /** Every active project, for the project switcher. */
  projects: StudioProjectRef[];
  /** The project's pictures, the final look first. */
  files: StudioPictureView[];
  /** The small line over the preview title: the description's first clause when it has one, else the discipline. */
  kicker: string;
  /** The preview paragraph: the mood board text, else the description. */
  body: string;
  /** Hero, then two supporting pictures for the preview page. */
  hero: StudioPictureView | null;
  supporting: StudioPictureView[];
  owner: { fullName: string; discipline: string };
  /** The public project page, where "Publish web portfolio" leads. */
  publicHref: string;
  /** Whether the project is published: "Your published page uses this template". */
  published: boolean;
  /** What publishing still needs (a Brief and a Final look), as on the Workbench. */
  missingToPublish: string[];
}

/** null when the student has no active project to make a portfolio from. */
export async function getGenerator(projectId?: string | null): Promise<GeneratorView | null> {
  const { t, owner } = await session();
  return generatorView(t, owner, projectId);
}

export function generatorView(t: Tables, owner: Profile, projectId?: string | null): GeneratorView | null {
  const project = toolProject(t, owner, projectId);
  if (!project) return null;
  const finalIds = projectItemIds(t, project.id, "final");
  const ids = [...new Set([...finalIds, ...projectItemIds(t, project.id)])];
  const files = itemsByIds(t, ids)
    .filter((item) => item.kind === "image")
    .map((item) => pictureOf(item));
  // The template's mood board stage ("mood", "concept" or "moodboard") gives the preview's text
  // and pictures.
  const moodKey = templateFor(project.discipline).find((stage) => stage.showsPalette)?.key ?? "";
  const moodboard = stagesOf(t, project.id).find((stage) => stage.stage === moodKey);
  const mood = itemsByIds(t, projectItemIds(t, project.id, moodKey))
    .filter((item) => item.kind === "image")
    .map((item) => pictureOf(item));
  const [clause, rest] = project.description.split(/,\s(.+)/);
  const pictures = itemsByIds(t, ids).filter((item) => item.kind === "image");
  return {
    // "Palette pulled from your images": the project's own palette, else its pictures' stored ones.
    project: { ...toolProjectOf(project), palette: project.palette.length > 0 ? project.palette : palettePulledFrom(pictures) },
    projects: activeProjects(t, owner).map(refOf),
    files,
    kicker: rest ? clause : disciplineLabel(owner.discipline),
    // Her own words: the Assistant's blocks in the notes never reach the portfolio.
    body: studentOwnText(moodboard?.body, moodboard?.assistant_notes) ?? project.description,
    hero: files.find((file) => finalIds.includes(file.id)) ?? null,
    supporting: mood.slice(0, 2),
    owner: { fullName: owner.full_name, discipline: disciplineLabel(owner.discipline) },
    publicHref: `/${owner.username}/${project.slug}`,
    published: project.published_at !== null,
    missingToPublish: missingToPublish(stageViews(t, project)),
  };
}

export interface MotionAdView {
  project: ToolProjectView;
  projects: StudioProjectRef[];
  /** The text on the ad to start with: the title up to its first comma. */
  defaultText: string;
  /** "<name>, textile design" (MotionAd.dc.html:51). */
  subtitle: string;
}

/** null when the student has no active project to make an ad from. */
export async function getMotionAd(projectId?: string | null): Promise<MotionAdView | null> {
  const { t, owner } = await session();
  return motionAdView(t, owner, projectId);
}

export function motionAdView(t: Tables, owner: Profile, projectId?: string | null): MotionAdView | null {
  const project = toolProject(t, owner, projectId);
  if (!project) return null;
  return {
    project: toolProjectOf(project),
    projects: activeProjects(t, owner).map(refOf),
    defaultText: project.title.split(",")[0].trim(),
    subtitle: `${owner.full_name}, ${disciplineLabel(owner.discipline).toLowerCase()}`,
  };
}

export interface TechPackView {
  project: ToolProjectView;
  /** The active projects, plus this one when it is finished. */
  projects: StudioProjectRef[];
  /** null when the project has no tech pack yet; the builder offers to start one. */
  techPack: TechPack | null;
}

export async function getTechPack(projectId: UUID): Promise<TechPackView | null> {
  const { t, owner } = await session();
  return techPackView(t, owner, projectId);
}

/** Any of the student's own projects, finished ones included (its Tech pack stage links here). */
export function techPackView(t: Tables, owner: Profile, projectId: UUID): TechPackView | null {
  const project = ownProjects(t, owner).find((candidate) => candidate.id === projectId);
  if (!project) return null;
  const pack = t.tech_packs.find((candidate) => candidate.project_id === project.id) ?? null;
  const active = activeProjects(t, owner);
  return {
    project: { ...toolProjectOf(project), garment: garmentFor(pack?.look_name, project.title, project.description) },
    projects: (active.some((candidate) => candidate.id === project.id) ? active : [...active, project]).map(refOf),
    techPack: pack,
  };
}
