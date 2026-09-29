import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { savedFromCaption, savedFromLine, sourceCaption } from "../captions";
import { firstName, shortDate } from "../dates";
import { disciplineLabel, templateFor, templateStageOf, type ToolId } from "../disciplines";
import {
  aditi,
  items,
  PLACEHOLDER_GARMENT,
  profiles,
  projectItems,
  projects,
  projectStages,
  studioMock,
  techPacks,
} from "../mock";
import type { FrontRowPeriod } from "../mock/studio";
import { countedStages, currentStage, projectProgress } from "../progress";
import { currentStudentUsername } from "./persona";
import { techPackHref, workbenchHref } from "../studio-nav";
import { colorClusters, tagOptions, type ColorCluster } from "../swatchbook";
import type {
  AssetStatus,
  ChecklistItem,
  DateString,
  EventSource,
  Hex,
  Item,
  ItemKind,
  PaletteColor,
  Profile,
  Project,
  ProjectStage,
  StageKey,
  TechPack,
  TemplateId,
  UUID,
} from "../types";

// What the Studio screens read. Mock data for now, for the signed-in student: a development
// persona until M4 (src/lib/data/persona.ts; Aditi Rao, Textile design, by default). From L0
// these functions read the local store, from M4 Supabase, and the screens do not change.
// Every function is async for that reason. Each project's stages are its own rows, copied
// from its discipline's template (src/lib/disciplines): nothing here assumes seven.
//
// The screens keep their own edits (a ticked checklist, a moved card, a new callout) in
// client state until the tables exist (M5, M6); nothing here writes.

export type { FrontRowPeriod } from "../mock/studio";

/** The signed-in student's profile. */
async function studentProfile(): Promise<Profile> {
  const username = await currentStudentUsername();
  return profiles.find((profile) => profile.username === username) ?? aditi;
}

/**
 * The mock analytics, insights and lists on Today and Front Row are Aditi's; any other
 * persona sees the "nothing yet" states until events are recorded (M8).
 */
function hasMockActivity(owner: Profile): boolean {
  return owner.id === aditi.id;
}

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

/** A picture in the Studio: a color tile until real images exist. */
export interface StudioPictureView {
  id: UUID;
  color: Hex;
  /** A garment flat drawn on the tile (the final look, a sketch scan), or null. */
  garment: Garment | null;
  /** The item title, or its source caption when it has none. */
  label: string;
  width: number;
  height: number;
}

function stagesOf(projectId: UUID): ProjectStage[] {
  return projectStages
    .filter((stage) => stage.project_id === projectId)
    .sort((a, b) => a.position - b.position);
}

function itemById(id: UUID): Item | undefined {
  return items.find((item) => item.id === id);
}

function ownProjects(owner: Profile): Project[] {
  return projects
    .filter((project) => project.owner_id === owner.id)
    .sort((a, b) => a.sort_order - b.sort_order);
}

function activeProjects(owner: Profile): Project[] {
  return ownProjects(owner).filter((project) => project.status === "active");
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
function projectItemIds(projectId: UUID, stage?: StageKey | null): UUID[] {
  const ids = projectItems
    .filter((link) => link.project_id === projectId && (stage === undefined || link.stage === stage))
    .sort((a, b) => a.position - b.position)
    .map((link) => link.item_id);
  return [...new Set(ids)];
}

function pictureOf(item: Item, garment: Garment | null = null): StudioPictureView {
  return {
    id: item.id,
    color: item.palette[0]?.hex ?? "#E6E8E1",
    garment: garment ?? studioMock.ITEM_SKETCH[item.id] ?? null,
    label: item.title ?? sourceCaption(item),
    width: item.width,
    height: item.height,
  };
}

/** "Stage 7 of 8, application": the place among the stages that count (skipped ones do not). */
function stageText(stages: ProjectStage[]): string {
  const counted = countedStages(stages);
  const current = currentStage(stages);
  if (!current) return counted.length > 0 ? "All stages done" : "Not started";
  const place = counted.findIndex((stage) => stage.id === current.id) + 1;
  return `Stage ${place} of ${counted.length}, ${current.label.toLowerCase()}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function rowOf(project: Project, owner: Profile): ProjectRowView {
  const stages = stagesOf(project.id);
  const references = projectItemIds(project.id, null).length;
  const meta = [plural(references, "reference", "references")];
  if (project.look_count) meta.push(plural(project.look_count, "look", "looks"));
  if (project.due_date) meta.push(`due ${shortDate(project.due_date)}`);
  return {
    ...refOf(project),
    stageText: stageText(stages),
    progress: projectProgress(stages),
    meta,
    published: project.published_at !== null,
    publicHref: project.published_at ? `/${owner.username}/${project.slug}` : null,
    techPackHref: techPackHref(project.id),
  };
}

function userOf(profile: Profile): StudioUserView {
  const label = disciplineLabel(profile.discipline);
  return {
    fullName: profile.full_name,
    firstName: firstName(profile.full_name),
    username: profile.username,
    discipline: profile.discipline,
    disciplineLine: profile.year.trim() ? `${label}, ${profile.year.trim().toLowerCase()}` : label,
    avatarColor: ownProjects(profile)[0]?.color ?? "#2E3A87",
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

export async function getStudioShell(): Promise<StudioShellView> {
  const owner = await studentProfile();
  return { user: userOf(owner), projects: activeProjects(owner).map(refOf) };
}

// ---------------------------------------------------------------------------------------
// Today
// ---------------------------------------------------------------------------------------

export interface SavedTileView {
  id: UUID;
  color: Hex;
  garment: Garment | null;
  /** "From camera", "From Instagram" (savedFromCaption). */
  caption: string;
  title: string | null;
}

export interface ComingUpView {
  id: string;
  /** null for an unconfirmed industry date, shown as "[date]". */
  date: DateString | null;
  /** "Oct 14" or "[date]". */
  dateLabel: string;
  title: string;
}

export interface TodayView {
  user: StudioUserView;
  /** Up to three active projects, in portfolio order. */
  projects: ProjectRowView[];
  /**
   * The lead Front Row insight and its action, with the toast the action shows. null while
   * there is nothing to say yet (the card then asks the student to share their link).
   */
  insight: { text: string; action: string; doneTitle: string } | null;
  thisWeek: string[];
  justSaved: SavedTileView[];
  someday: string[];
  opportunities: string[];
  comingUp: ComingUpView[];
}

export async function getToday(): Promise<TodayView> {
  const owner = await studentProfile();
  const activity = hasMockActivity(owner);
  const saved = items
    .filter((item) => item.owner_id === owner.id && item.kind === "image")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 6);

  return {
    user: userOf(owner),
    projects: activeProjects(owner)
      .slice(0, 3)
      .map((project) => rowOf(project, owner)),
    insight: activity ? { ...studioMock.todayInsight, doneTitle: "Monsoon is first on your portfolio" } : null,
    thisWeek: activity ? studioMock.thisWeek : [],
    justSaved: saved.map((item) => ({
      id: item.id,
      color: item.palette[0]?.hex ?? "#E6E8E1",
      garment: studioMock.ITEM_SKETCH[item.id] ?? null,
      caption: savedFromCaption(item),
      title: item.title,
    })),
    someday: activity ? studioMock.someday : [],
    opportunities: activity ? studioMock.opportunities : [],
    comingUp: comingUp(owner),
  };
}

/**
 * "Coming up": the student's calendar entries plus each active project's due date, dated
 * ones first by date, then unconfirmed industry dates. A due date on the same day as an
 * entry is left out: the entry already names it (Monsoon is due on its jury day).
 */
function comingUp(owner: Profile): ComingUpView[] {
  const entries: ComingUpView[] = studioMock.calendarEntries
    .filter((entry) => entry.owner_id === owner.id)
    .map((entry) => ({
      id: entry.id,
      date: entry.date,
      dateLabel: entry.date ? shortDate(entry.date) : "[date]",
      title: entry.title,
    }));
  const taken = new Set(entries.map((entry) => entry.date));
  const due: ComingUpView[] = activeProjects(owner)
    .filter((project) => project.due_date && !taken.has(project.due_date))
    .map((project) => ({
      id: `due-${project.id}`,
      date: project.due_date,
      dateLabel: shortDate(project.due_date as DateString),
      title: `${project.title} due`,
    }));
  return [...entries, ...due].sort((a, b) => {
    if (a.date && b.date) return a.date.localeCompare(b.date);
    return a.date ? -1 : b.date ? 1 : 0;
  });
}

// ---------------------------------------------------------------------------------------
// Swatchbook
// ---------------------------------------------------------------------------------------

export interface SwatchItemView {
  id: UUID;
  kind: ItemKind;
  title: string | null;
  note: string | null;
  /** Mono provenance caption: "Camera, Fort Kochi". */
  caption: string;
  /** "Saved from your camera, Fort Kochi" (Swatchbook.dc.html:80). */
  savedFrom: string;
  /** palette[0], the tile color until real images exist. */
  color: Hex;
  palette: PaletteColor[];
  tags: string[];
  /** Outline flat for a sketch scan (Swatchbook.dc.html:63). */
  sketch: Garment | null;
  /** The card's image block on the cutting table, in px (a sixth of the image size). */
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

/** Table cards show images at a sixth of their pixel size (src/lib/mock/items.ts). */
const TABLE_SCALE = 6;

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
  const owner = await studentProfile();
  const own = items
    .filter((item) => item.owner_id === owner.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  let unplaced = 0;

  const views = own.map((item): SwatchItemView => {
    const placed =
      item.canvas_x !== null && item.canvas_y !== null
        ? { x: item.canvas_x, y: item.canvas_y, rotation: item.canvas_rotation ?? 0 }
        : firstPlacement(unplaced++, item.id);
    return {
      id: item.id,
      kind: item.kind,
      title: item.title,
      note: item.note,
      caption: sourceCaption(item),
      savedFrom: savedFromLine(item),
      color: item.palette[0]?.hex ?? "#E6E8E1",
      palette: item.palette,
      tags: item.tags,
      sketch: studioMock.ITEM_SKETCH[item.id] ?? null,
      tableWidth: Math.round(item.width / TABLE_SCALE),
      tableHeight: Math.round(item.height / TABLE_SCALE),
      ...placed,
      projectIds: [
        ...new Set(projectItems.filter((link) => link.item_id === item.id).map((link) => link.project_id)),
      ],
      created_at: item.created_at,
    };
  });

  return {
    items: views,
    clusters: colorClusters(own),
    tags: tagOptions(own),
    projects: activeProjects(owner).map(refOf),
  };
}

// ---------------------------------------------------------------------------------------
// Workbench
// ---------------------------------------------------------------------------------------

export interface WorkbenchListView {
  /** In progress, in portfolio order. */
  active: ProjectRowView[];
  /** Archived projects (published earlier), newest first. */
  finished: ProjectRowView[];
}

export async function getWorkbenchList(): Promise<WorkbenchListView> {
  const owner = await studentProfile();
  const own = ownProjects(owner);
  const row = (project: Project) => rowOf(project, owner);
  return {
    active: own.filter((project) => project.status === "active").map(row),
    finished: own
      .filter((project) => project.status === "archived")
      .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
      .map(row),
  };
}

export type StageStatus = "done" | "current" | "upcoming" | "skipped";

export interface WorkbenchStageView {
  key: StageKey;
  position: number;
  /** "01" to "N" */
  number: string;
  label: string;
  status: StageStatus;
  /** "Done", "In progress", "Not started" (Workbench.dc.html:127) or "Skipped". */
  statusLabel: string;
  /** The tools this stage offers (its template's; none for a custom stage). */
  tools: ToolId[];
  /** The stage that shows the project's named palette (the template's mood board stage). */
  showsPalette: boolean;
  /** The stage whose tools include the tech pack builder: it shows the tech pack's flat. */
  techPackStage: boolean;
  /** Custom chapter title, if any. */
  title: string | null;
  /** The stage's text (the Brief's rich text, a stage summary). */
  body: string | null;
  /**
   * The panel's hint sentence: for a stage in progress, its "what is in, what is left" line
   * when there is one; else the stage summary (body) when there is one; else the template's
   * hint for the stage.
   */
  hint: string;
  completedAt: string | null;
  /** The stage's own checklist, or its template's starting list while it has none and is not done. */
  checklist: ChecklistItem[];
  pictures: StudioPictureView[];
}

export interface MadeFromView {
  id: string;
  label: string;
  /** "Ready", "Rendering" or "After publish". */
  status: "Ready" | "Rendering" | "After publish" | "Failed";
  href: string;
}

export interface WorkbenchProjectView {
  project: StudioProjectRef & {
    description: string;
    slug: string;
    template: TemplateId;
    dueDate: DateString | null;
    lookCount: number | null;
    published: boolean;
  };
  stages: WorkbenchStageView[];
  /** The stage selected when the page opens: the current one, or Final looks when all are done. */
  initialStage: StageKey;
  progress: number;
  references: StudioPictureView[];
  madeFrom: MadeFromView[];
  materials: { color: Hex; label: string }[];
  collaborators: { name: string; color: Hex; role: string }[];
  /** The tech pack's look, for the Tech pack stage's flat preview. */
  techPack: { lookName: string; garment: Garment } | null;
  techPackHref: string;
  /** "Preview portfolio page" and the "View page" link after publishing. */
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
 * each with its template stage's tools, hint and starting checklist. A draft passes no rows
 * and gets its discipline's template as it would be created.
 */
function stageViews(projectId: UUID | null, discipline: string, rows: ProjectStage[]): WorkbenchStageView[] {
  const stages: ProjectStage[] =
    rows.length > 0
      ? [...rows].sort((a, b) => a.position - b.position)
      : templateFor(discipline).map((template, index) => ({
          id: `draft-${template.key}`,
          project_id: "draft",
          stage: template.key,
          label: template.label,
          is_custom: false,
          skipped_at: null,
          position: index + 1,
          title: null,
          body: null,
          completed_at: null,
          checklist: [],
        }));
  const current = currentStage(stages);
  const heroGarment = projectId ? (PLACEHOLDER_GARMENT[projectId] ?? null) : null;
  return stages.map((stage) => {
    const key = stage.stage;
    const template = templateStageOf(discipline, key);
    const done = Boolean(stage.completed_at);
    const status: StageStatus = stage.skipped_at
      ? "skipped"
      : done
        ? "done"
        : current?.id === stage.id
          ? "current"
          : "upcoming";
    const body = stage.body;
    const pictures = projectId
      ? projectItemIds(projectId, key)
          .map(itemById)
          .filter((item): item is Item => item !== undefined && item.kind === "image")
          .map((item) => pictureOf(item, key === "final" ? heroGarment : null))
      : [];
    const tools = [...(template?.tools ?? [])];
    return {
      key,
      position: stage.position,
      number: String(stage.position).padStart(2, "0"),
      label: stage.label,
      status,
      statusLabel: { done: "Done", current: "In progress", upcoming: "Not started", skipped: "Skipped" }[status],
      tools,
      showsPalette: template?.showsPalette ?? false,
      techPackStage: tools.includes("tech_pack"),
      title: stage.title,
      body,
      // A stage in progress says what is in and what is left, when the student has that
      // line (Workbench.dc.html:114). Otherwise: the Brief's text is its content, shown in
      // the panel; every other stage's text is its summary line (Workbench.dc.html:110-113).
      hint:
        (!done ? studioMock.STAGE_SUMMARY[stage.id] : undefined) ??
        (key !== "brief" && body ? body : (template?.hint ?? "")),
      completedAt: stage.completed_at,
      checklist:
        stage.checklist.length > 0 || done
          ? stage.checklist
          : (template?.defaultChecklist ?? []).map((item) => ({ label: item, done: false })),
      pictures,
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

export async function getWorkbenchProject(projectId: UUID): Promise<WorkbenchProjectView | null> {
  const owner = await studentProfile();
  const project = ownProjects(owner).find((candidate) => candidate.id === projectId);
  if (!project) return null;
  const stages = stagesOf(project.id);
  const views = stageViews(project.id, project.discipline, stages);
  const pack = techPacks.find((candidate) => candidate.project_id === project.id);
  const madeFrom: MadeFromView[] = studioMock.generatedAssets
    .filter((asset) => asset.project_id === project.id && asset.kind !== "pdf")
    .map((asset) => ({
      id: asset.id,
      label: studioMock.ASSET_DISPLAY[asset.id]?.workbench ?? "Motion ad",
      status: ASSET_STATUS[asset.status],
      href: asset.kind === "reel" ? "/studio/tools/reels" : "/studio/tools/motion-ad",
    }));
  if (madeFrom.length > 0 || project.published_at) {
    // The PDF is made from the published page (Workbench.dc.html:86).
    madeFrom.push({
      id: `pdf-${project.id}`,
      label: "Portfolio PDF",
      status: "After publish",
      href: "/studio/tools/portfolio-generator",
    });
  }

  return {
    project: {
      ...refOf(project),
      description: project.description,
      slug: project.slug,
      template: project.template,
      dueDate: project.due_date,
      lookCount: project.look_count,
      published: project.published_at !== null,
    },
    stages: views,
    initialStage: currentStage(stages)?.stage ?? "final",
    progress: projectProgress(stages),
    references: projectItemIds(project.id, null)
      .map(itemById)
      .filter((item): item is Item => item !== undefined)
      .map((item) => pictureOf(item)),
    madeFrom,
    materials: studioMock.materials[project.id] ?? [],
    collaborators: studioMock.collaborators[project.id] ?? [],
    techPack: pack
      ? { lookName: pack.look_name, garment: PLACEHOLDER_GARMENT[project.id] ?? "dress" }
      : null,
    techPackHref: techPackHref(project.id),
    publicHref: `/${owner.username}/${project.slug}`,
    missingToPublish: missingToPublish(views),
  };
}

/** The query that carries a draft project between pages: title and color without "#". */
function draftQuery(title: string, color: Hex): string {
  return new URLSearchParams({ title, color: color.replace(/^#/, "") }).toString();
}

/**
 * A project that has just been created with "New project" (saved from L0): its discipline's
 * template stages, empty, the brief current. The Workbench opens it at
 * /studio/workbench/draft?title=&color=.
 */
export async function draftProjectView(title: string, color: Hex): Promise<WorkbenchProjectView> {
  const owner = await studentProfile();
  const stages = stageViews(null, owner.discipline, []);
  return {
    project: {
      id: "draft",
      title,
      color,
      palette: [],
      href: `/studio/workbench/draft?${draftQuery(title, color)}`,
      description: "",
      slug: "",
      template: "editorial",
      dueDate: null,
      lookCount: null,
      published: false,
    },
    stages,
    initialStage: "brief",
    progress: 0,
    references: [],
    madeFrom: [],
    materials: [],
    collaborators: [],
    techPack: null,
    techPackHref: `/studio/tools/tech-pack/draft?${draftQuery(title, color)}`,
    publicHref: `/${owner.username}`,
    missingToPublish: missingToPublish(stages),
  };
}

// ---------------------------------------------------------------------------------------
// Front Row
// ---------------------------------------------------------------------------------------

export interface FrontRowView {
  period: FrontRowPeriod;
  totals: { views: number; recruiters: number };
  series: { all: number[]; recruiters: number[]; marker: { index: number; label: string } | null; summary: string };
  insights: { text: string; action?: string; hint?: string }[];
  whoLooked: { role: string; kind: "Recruiter" | "Brand"; detail: string }[];
  /** Published projects with views this period, most viewed first. */
  projects: { id: UUID; title: string; color: Hex; views: number }[];
  /** Shares in percent, largest first. */
  sources: { source: EventSource; label: string; share: number }[];
  assets: { id: UUID; title: string; color: Hex; stat: string }[];
  /** The portfolio link to share from the empty state. */
  portfolioHref: string;
  /** Whether there is anything to show yet; the page shows its empty state when not. */
  hasData: boolean;
}

export const SOURCE_LABELS: Record<EventSource, string> = {
  instagram: "Instagram bio link",
  qr: "QR cards at the show",
  linkedin: "LinkedIn",
  search: "Notch search",
  direct: "Direct",
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export async function getFrontRow(period: FrontRowPeriod): Promise<FrontRowView> {
  const owner = await studentProfile();
  const series = studioMock.viewSeries[period];
  const views = studioMock.projectViews[period];
  return {
    period,
    totals: { views: sum(series.all), recruiters: sum(series.recruiters) },
    series,
    insights: studioMock.insights,
    whoLooked: studioMock.whoLooked,
    projects: ownProjects(owner)
      .filter((project) => project.published_at && views[project.id])
      .map((project) => ({ id: project.id, title: project.title, color: project.color, views: views[project.id] }))
      .sort((a, b) => b.views - a.views),
    sources: (Object.entries(studioMock.sourceShares[period]) as [EventSource, number][])
      .map(([source, share]) => ({ source, label: SOURCE_LABELS[source], share }))
      .sort((a, b) => b.share - a.share),
    assets: studioMock.generatedAssets
      .filter((asset) => asset.owner_id === owner.id && studioMock.assetStats[asset.id])
      .map((asset) => ({
        id: asset.id,
        title: studioMock.ASSET_DISPLAY[asset.id]?.frontRow ?? "Motion ad",
        color: studioMock.ASSET_DISPLAY[asset.id]?.color ?? "#6F7479",
        stat: studioMock.assetStats[asset.id],
      })),
    portfolioHref: `/${owner.username}`,
    hasData: hasMockActivity(owner),
  };
}

// ---------------------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------------------

export interface ToolProjectView extends StudioProjectRef {
  description: string;
  template: TemplateId;
  garment: Garment;
}

function toolProjectOf(project: Project): ToolProjectView {
  return {
    ...refOf(project),
    description: project.description,
    template: project.template,
    garment: PLACEHOLDER_GARMENT[project.id] ?? "dress",
  };
}

/** The project a tool opens on: the one asked for, else the lead active project. */
function toolProject(owner: Profile, projectId?: string | null): Project {
  const active = activeProjects(owner);
  return active.find((project) => project.id === projectId) ?? active[0];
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
  /** What publishing still needs (a Brief and a Final look), as on the Workbench. */
  missingToPublish: string[];
}

export async function getGenerator(projectId?: string | null): Promise<GeneratorView> {
  const owner = await studentProfile();
  const project = toolProject(owner, projectId);
  const garment = PLACEHOLDER_GARMENT[project.id] ?? null;
  const finalIds = projectItemIds(project.id, "final");
  const ids = [...new Set([...finalIds, ...projectItemIds(project.id)])];
  const files = ids
    .map(itemById)
    .filter((item): item is Item => item !== undefined && item.kind === "image")
    .map((item) => pictureOf(item, finalIds.includes(item.id) ? garment : null));
  // The template's mood board stage ("mood", "concept" or "moodboard") gives the preview's text
  // and pictures.
  const moodKey = templateFor(project.discipline).find((stage) => stage.showsPalette)?.key ?? "";
  const moodboard = stagesOf(project.id).find((stage) => stage.stage === moodKey);
  const mood = projectItemIds(project.id, moodKey)
    .map(itemById)
    .filter((item): item is Item => item !== undefined && item.kind === "image")
    .map((item) => pictureOf(item));
  const [clause, rest] = project.description.split(/,\s(.+)/);
  return {
    project: toolProjectOf(project),
    projects: activeProjects(owner).map(refOf),
    files,
    kicker: rest ? clause : disciplineLabel(owner.discipline),
    body: moodboard?.body ?? project.description,
    hero: files.find((file) => finalIds.includes(file.id)) ?? null,
    supporting: mood.slice(0, 2),
    owner: { fullName: owner.full_name, discipline: disciplineLabel(owner.discipline) },
    publicHref: `/${owner.username}/${project.slug}`,
    missingToPublish: missingToPublish(stageViews(project.id, project.discipline, stagesOf(project.id))),
  };
}

export interface MotionAdView {
  project: ToolProjectView;
  projects: StudioProjectRef[];
  /** The text on the ad to start with: the title up to its first comma ("Monsoon"). */
  defaultText: string;
  /** "Aditi Rao, textile design" (MotionAd.dc.html:51). */
  subtitle: string;
}

export async function getMotionAd(projectId?: string | null): Promise<MotionAdView> {
  const owner = await studentProfile();
  const project = toolProject(owner, projectId);
  return {
    project: toolProjectOf(project),
    projects: activeProjects(owner).map(refOf),
    defaultText: project.title.split(",")[0].trim(),
    subtitle: `${owner.full_name}, ${disciplineLabel(owner.discipline).toLowerCase()}`,
  };
}

export interface TechPackView {
  project: ToolProjectView;
  projects: StudioProjectRef[];
  /** null when the project has no tech pack yet; the builder offers to start one. */
  techPack: TechPack | null;
}

/** The tech pack builder for a draft project: no pack yet, so it offers to start one. */
export async function draftTechPackView(title: string, color: Hex): Promise<TechPackView> {
  const owner = await studentProfile();
  return {
    project: {
      id: "draft",
      title,
      color,
      palette: [],
      href: `/studio/workbench/draft?${draftQuery(title, color)}`,
      description: "",
      template: "editorial",
      garment: "dress",
    },
    projects: activeProjects(owner).map(refOf),
    techPack: null,
  };
}

export async function getTechPack(projectId: UUID): Promise<TechPackView | null> {
  const owner = await studentProfile();
  const project = activeProjects(owner).find((candidate) => candidate.id === projectId);
  if (!project) return null;
  return {
    project: toolProjectOf(project),
    projects: activeProjects(owner).map(refOf),
    techPack: techPacks.find((pack) => pack.project_id === project.id) ?? null,
  };
}

