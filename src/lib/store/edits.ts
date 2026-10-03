import { cleanDate } from "../dates";
import { templateFor, templateStageOf } from "../disciplines";
import { MAX_PALETTE, palettePulledFrom, withPaletteTags } from "../palette";
import { MAX_TEXT } from "../saving";
import type {
  BomLine,
  ChecklistItem,
  FlatCallout,
  Hex,
  Item,
  ItemKind,
  ItemSource,
  Measurement,
  PaletteColor,
  Profile,
  Project,
  ProjectStage,
  ProjectStatus,
  StageKey,
  TechPack,
  TemplateId,
  Timestamp,
  UUID,
} from "../types";
import type { Tables } from "./tables";

// Every change the Studio makes to the store (docs/BUILD_PLAN.md, L0), as pure functions that
// edit the tables in place. The server actions (src/app/studio/actions.ts) run them inside
// writeTables, which hands them a copy and saves it; the tests run them on the seed. Each
// one checks that what it touches belongs to the student, and throws an EditError with a
// sentence the Studio can show when it cannot do the change.

export class EditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EditError";
  }
}

/** The clock and the id source for one change, so tests can fix both. */
export interface EditContext {
  now: Timestamp;
  newId: () => UUID;
}

export function editContext(): EditContext {
  return { now: new Date().toISOString(), newId: () => crypto.randomUUID() };
}

// ---------------------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------------------

/** The student's own project, or an EditError. */
export function ownProject(t: Tables, owner: Profile, projectId: UUID): Project {
  const project = t.projects.find((candidate) => candidate.id === projectId && candidate.owner_id === owner.id);
  if (!project) throw new EditError("That project is not in your Studio.");
  return project;
}

/** A stage of the student's own project, or an EditError. */
export function ownStage(t: Tables, owner: Profile, projectId: UUID, key: StageKey): { project: Project; stage: ProjectStage } {
  const project = ownProject(t, owner, projectId);
  const stage = t.project_stages.find((candidate) => candidate.project_id === project.id && candidate.stage === key);
  if (!stage) throw new EditError("That stage is not in this project.");
  return { project, stage };
}

/** The student's own Swatchbook item, or an EditError. */
export function ownItem(t: Tables, owner: Profile, itemId: UUID): Item {
  const item = t.items.find((candidate) => candidate.id === itemId && candidate.owner_id === owner.id);
  if (!item) throw new EditError("That item is not in your Swatchbook.");
  return item;
}

/** Marks the project changed now. */
export function touch(project: Project, ctx: EditContext) {
  project.updated_at = ctx.now;
}

// ---------------------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------------------

/** Spaces collapsed, ends trimmed, at most 120 characters; an empty name is refused. */
export function cleanTitle(value: string): string {
  const title = value.trim().replace(/\s+/g, " ").slice(0, 120).trim();
  if (!title) throw new EditError("Give the project a name.");
  return title;
}

/** "Monsoon, reworked in khadi" becomes "monsoon-reworked-in-khadi". */
export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug || "project";
}

/** A slug free among the student's projects: "kolam-knitted", then "kolam-knitted-2". */
function freeSlug(t: Tables, owner: Profile, title: string): string {
  const base = slugify(title);
  const taken = new Set(t.projects.filter((project) => project.owner_id === owner.id).map((project) => project.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

const HEX = /^#[0-9A-F]{6}$/i;

export interface NewProjectInput {
  title: string;
  color: Hex;
}

/**
 * "New project": the project, last in the student's order, and its stages copied from the
 * student's discipline template, empty, the brief current. Returns the new project.
 */
export function createProject(t: Tables, owner: Profile, input: NewProjectInput, ctx: EditContext): Project {
  const title = cleanTitle(input.title);
  if (!HEX.test(input.color)) throw new EditError("Choose a color for the project.");
  const own = t.projects.filter((project) => project.owner_id === owner.id);
  const project: Project = {
    id: ctx.newId(),
    owner_id: owner.id,
    title,
    slug: freeSlug(t, owner, title),
    description: "",
    color: input.color.toUpperCase(),
    palette: [],
    template: "editorial",
    due_date: null,
    look_count: null,
    sort_order: own.reduce((max, candidate) => Math.max(max, candidate.sort_order), 0) + 1,
    status: "active",
    published_at: null,
    verified_at: null,
    hero_item_id: null,
    discipline: owner.discipline,
    // "How AI was used" shows on the public page unless the student turns it off (§7.3).
    show_ai_log: true,
    created_at: ctx.now,
    updated_at: ctx.now,
  };
  t.projects.push(project);
  templateFor(owner.discipline).forEach((stage, index) => {
    t.project_stages.push({
      id: ctx.newId(),
      project_id: project.id,
      stage: stage.key,
      label: stage.label,
      is_custom: false,
      skipped_at: null,
      position: index + 1,
      title: null,
      body: null,
      completed_at: null,
      checklist: [],
      assistant_notes: [],
    });
  });
  return project;
}

/** What "Project details" changes. A field left out stays as it is. */
export interface ProjectDetailsPatch {
  title?: string;
  /** One line under the title on the portfolio page; "" or null clears it. */
  description?: string | null;
  /** "#8E3328": the project's color, the Studio accent while it is active. */
  color?: string;
  /** "2026-11-20", or null for none. */
  due_date?: string | null;
  /** How many looks are planned, 1 to 60, or null to decide later. */
  look_count?: number | null;
}

/** The longest one-line description a project keeps. */
export const MAX_DESCRIPTION = 160;
export const MAX_LOOKS = 60;

/**
 * "Project details": name, line, color, due date and planned looks. The slug never changes,
 * published or not (a shared address keeps working).
 */
export function updateProjectDetails(t: Tables, owner: Profile, projectId: UUID, patch: ProjectDetailsPatch, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  const next = { ...project };
  if (patch.title !== undefined) next.title = cleanTitle(patch.title);
  if (patch.description !== undefined) next.description = short(patch.description, MAX_DESCRIPTION) ?? "";
  if (patch.color !== undefined) {
    if (!HEX.test(patch.color)) throw new EditError("Choose a color for the project.");
    next.color = patch.color.toUpperCase();
  }
  if (patch.due_date !== undefined) {
    const date = patch.due_date === null || patch.due_date === "" ? null : cleanDate(patch.due_date);
    if (patch.due_date && !date) throw new EditError("Enter the due date as a date, like 2026-10-14.");
    next.due_date = date;
  }
  if (patch.look_count !== undefined) {
    const looks = patch.look_count;
    if (looks !== null && (!Number.isInteger(looks) || looks < 1 || looks > MAX_LOOKS)) {
      throw new EditError(`Plan between 1 and ${MAX_LOOKS} looks, or leave it empty.`);
    }
    next.look_count = looks;
  }
  // Every field checked before any is written: a refused change leaves the project as it was.
  Object.assign(project, next);
  touch(project, ctx);
  return project;
}

/**
 * "Mark as finished" (status archived) or "Move back to in progress" (active). A finished
 * project leaves Today, the sidebar and the tools' lists; it stays on the portfolio while
 * published, and its Workbench page still opens.
 */
export function setProjectStatus(t: Tables, owner: Profile, projectId: UUID, status: ProjectStatus, ctx: EditContext): Project {
  if (status !== "active" && status !== "archived") throw new EditError("A project is in progress or finished.");
  const project = ownProject(t, owner, projectId);
  project.status = status;
  touch(project, ctx);
  return project;
}

export function renameProject(t: Tables, owner: Profile, projectId: UUID, title: string, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  // The slug stays: a published page keeps its address.
  project.title = cleanTitle(title);
  touch(project, ctx);
  return project;
}

const TEMPLATES: readonly TemplateId[] = [
  "editorial",
  "atelier",
  "monochrome",
  "zine",
  "runway",
  "archive",
  "swiss",
  "craft",
];

export function setTemplate(t: Tables, owner: Profile, projectId: UUID, template: string, ctx: EditContext): Project {
  if (!TEMPLATES.includes(template as TemplateId)) throw new EditError("That template does not exist.");
  const project = ownProject(t, owner, projectId);
  project.template = template as TemplateId;
  touch(project, ctx);
  return project;
}

/** Image item ids linked to a project's stage, in order. */
function stageImageIds(t: Tables, projectId: UUID, key: StageKey): UUID[] {
  return t.project_items
    .filter((link) => link.project_id === projectId && link.stage === key)
    .sort((a, b) => a.position - b.position)
    .map((link) => link.item_id)
    .filter((id) => t.items.find((item) => item.id === id)?.kind === "image");
}

/** What publishing still needs (docs/SCREENS.md §6): a brief and a final look. */
export function missingToPublish(t: Tables, project: Project): string[] {
  const stages = t.project_stages.filter((stage) => stage.project_id === project.id);
  const brief = stages.find((stage) => stage.stage === "brief");
  const missing: string[] = [];
  if (!brief?.body?.trim()) missing.push("Brief");
  if (stageImageIds(t, project.id, "final").length === 0) missing.push("Final looks");
  return missing;
}

/**
 * The project's cover (hero_item_id) is always the first picture of its final stage, by
 * position; null without one (docs/SCREENS.md §6, "first one becomes the hero"). Every edit of
 * the final stage and every publish calls this.
 */
export function syncHero(t: Tables, project: Project): void {
  project.hero_item_id = stageImageIds(t, project.id, "final")[0] ?? null;
}

/**
 * Publishes the project to the student's portfolio, or updates the page when it is already
 * published (it keeps its first publishing date). The cover is the first final look (syncHero).
 */
export function publishProject(t: Tables, owner: Profile, projectId: UUID, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  const missing = missingToPublish(t, project);
  if (missing.length > 0) {
    const what = missing.length === 2 ? "a brief and a final look" : missing[0] === "Brief" ? "a brief" : "a final look";
    throw new EditError(`Add ${what} before you publish.`);
  }
  project.published_at ??= ctx.now;
  syncHero(t, project);
  touch(project, ctx);
  return project;
}

export function unpublishProject(t: Tables, owner: Profile, projectId: UUID, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  project.published_at = null;
  touch(project, ctx);
  return project;
}

/** Puts the project first in the student's order (the portfolio's lead, Today's first row). */
export function moveProjectToFront(t: Tables, owner: Profile, projectId: UUID, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  const own = t.projects
    .filter((candidate) => candidate.owner_id === owner.id)
    .sort((a, b) => a.sort_order - b.sort_order);
  [project, ...own.filter((candidate) => candidate.id !== project.id)].forEach((candidate, index) => {
    candidate.sort_order = index + 1;
  });
  touch(project, ctx);
  return project;
}

// ---------------------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------------------

/**
 * The stage's "Still needed" list: its own, or its template's while it has none of its own
 * (the Workbench shows the template's until the student changes something). A stage the
 * student added has no template, whatever its key.
 */
export function checklistOf(project: Project, stage: ProjectStage): ChecklistItem[] {
  if (stage.checklist.length > 0 || stage.completed_at || stage.is_custom) return stage.checklist;
  return (templateStageOf(project.discipline, stage.stage)?.defaultChecklist ?? []).map((label) => ({
    label,
    done: false,
  }));
}

/**
 * Ticks or unticks one "Still needed" item. A stage that has no list of its own yet shows
 * its template's; the first tick saves that list with the change.
 */
export function setChecklistItem(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  key: StageKey,
  index: number,
  done: boolean,
  ctx: EditContext,
): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  const checklist = checklistOf(project, stage);
  if (!Number.isInteger(index) || index < 0 || index >= checklist.length) {
    throw new EditError("That item is not on the list.");
  }
  stage.checklist = checklist.map((item, i) => (i === index ? { ...item, done } : item));
  touch(project, ctx);
  return stage;
}

export function setStageDone(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  key: StageKey,
  done: boolean,
  ctx: EditContext,
): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  if (stage.skipped_at) throw new EditError("This stage is skipped. Bring it back before you mark it done.");
  // Saved before the stage is done, so the list it showed stays with it.
  stage.checklist = checklistOf(project, stage);
  stage.completed_at = done ? (stage.completed_at ?? ctx.now) : null;
  touch(project, ctx);
  return stage;
}

/** The longest stage text (the Brief, a stage's notes). */
export const MAX_STAGE_BODY = 20000;
/** The longest chapter title. */
export const MAX_STAGE_TITLE = 120;

/** A stage's chapter title on the portfolio page ("Wet earth, rust and the first grey sky"); empty clears it. */
export function setStageTitle(t: Tables, owner: Profile, projectId: UUID, key: StageKey, title: string, ctx: EditContext): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  stage.title = short(title, MAX_STAGE_TITLE);
  touch(project, ctx);
  return stage;
}

/** A stage's text (the Brief's rich text, a stage's notes). Blank text clears it. */
export function setStageBody(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  key: StageKey,
  body: string,
  ctx: EditContext,
): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  const text = body.replace(/\r\n?/g, "\n").trim().slice(0, MAX_STAGE_BODY);
  stage.body = text || null;
  touch(project, ctx);
  return stage;
}

// ---------------------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------------------

export interface NewItemInput {
  /** Set by the caller when a file is saved under the item's id first. */
  id?: UUID;
  kind: ItemKind;
  title?: string | null;
  note?: string | null;
  /** Images only: what the picture shows, in the student's words. Never a scraped page title. */
  alt_text?: string | null;
  storage_path?: string | null;
  url?: string | null;
  source: ItemSource;
  source_label?: string | null;
  /** A research save's credit line, licence label and source reference (step 3); null for everything else. */
  credit?: string | null;
  licence?: string | null;
  source_ref?: string | null;
  /** Images only: the named palette (paletteFromHexes on what the browser read). Its names become the first tags. */
  palette?: PaletteColor[];
  tags?: string[];
  width?: number;
  height?: number;
  /** Where it lands on the cutting table; null leaves it to the first-placement grid. */
  canvas?: { x: number; y: number; rotation: number } | null;
}

/** The longest credit line, licence label and source reference an item keeps (docs/DATA_MODEL.md, items). */
export const MAX_SOURCE_TEXT = { credit: 300, licence: 120, source_ref: 200 } as const;

/** Text on one line: spaces collapsed, ends trimmed, at most `max` characters; empty is null. */
export const short = (value: string | null | undefined, max: number) => {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max).trim() : null;
};

/** A note: line breaks kept (as \n), ends trimmed, at most `max` characters; empty is null. */
export const paragraph = (value: string | null | undefined, max: number) => {
  const text = value?.replace(/\r\n?/g, "\n").trim();
  return text ? text.slice(0, max).trim() : null;
};

/** Pixel sizes within reason, so a bad value cannot make a card the size of a city. */
const pixels = (value: number | undefined, fallback: number) =>
  value && Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 12000) : fallback;

/**
 * An item keeps at most this many of the student's own tags. Its palette's names (at most
 * MAX_PALETTE) come on top, so naming its colors never pushes out a tag the student chose.
 */
export const MAX_TAGS = 20;

/** The student's own tags: every tag that is not one of the palette's names. */
function ownTags(tags: readonly string[], palette: readonly PaletteColor[]): string[] {
  const names = new Set(palette.map((color) => color.name));
  return tags.filter((tag) => !names.has(tag));
}

/**
 * A palette as stored: valid hexes in capitals, names trimmed, each name and hex once, at
 * most five (MAX_PALETTE). Names come from paletteFromHexes on the server, never the browser.
 */
export function cleanPalette(palette: readonly PaletteColor[] | undefined): PaletteColor[] {
  const clean: PaletteColor[] = [];
  for (const color of palette ?? []) {
    const name = color.name.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!name || !HEX.test(color.hex)) continue;
    const hex = color.hex.toUpperCase();
    if (clean.some((kept) => kept.name === name || kept.hex === hex)) continue;
    clean.push({ name, hex });
    if (clean.length === MAX_PALETTE) break;
  }
  return clean;
}

/** A new Swatchbook item: a capture, an image dropped on the page or uploaded to a stage, a saved link. */
export function addItem(t: Tables, owner: Profile, input: NewItemInput, ctx: EditContext): Item {
  const image = input.kind === "image";
  const palette = image ? cleanPalette(input.palette) : [];
  const cleaned = (input.tags ?? []).map((tag) => tag.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean);
  const tags = ownTags([...new Set(cleaned)], palette).slice(0, MAX_TAGS);
  const item: Item = {
    id: input.id ?? ctx.newId(),
    owner_id: owner.id,
    kind: input.kind,
    title: short(input.title, MAX_TEXT.title),
    note: paragraph(input.note, MAX_TEXT.note),
    alt_text: image ? short(input.alt_text, MAX_TEXT.alt) : null,
    storage_path: input.storage_path ?? null,
    cutout_path: null,
    url: short(input.url, MAX_TEXT.link),
    source: input.source,
    source_label: short(input.source_label, 120),
    credit: short(input.credit, MAX_SOURCE_TEXT.credit),
    licence: short(input.licence, MAX_SOURCE_TEXT.licence),
    source_ref: short(input.source_ref, MAX_SOURCE_TEXT.source_ref),
    palette,
    // The palette's names first (DATA_MODEL), then the student's own ("Someday").
    tags: withPaletteTags(tags, palette),
    width: pixels(input.width, image ? 1600 : 1080),
    height: pixels(input.height, image ? 2000 : 720),
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: ctx.now,
  };
  if (t.items.some((existing) => existing.id === item.id)) throw new EditError("That item exists already.");
  if (input.canvas) Object.assign(item, tablePlace(input.canvas, 0));
  t.items.push(item);
  return item;
}

/** What "Edit details" changes. A field left out stays as it is; "" or null clears it. */
export interface ItemDetails {
  title?: string | null;
  /** Images only; ignored for links and notes. */
  alt_text?: string | null;
  note?: string | null;
}

/**
 * An item's title, description (alt_text) and note, from the Swatchbook's "Edit details" and
 * the share page's note. A note item's text is the item, so it cannot be cleared.
 */
export function editItemDetails(t: Tables, owner: Profile, itemId: UUID, details: ItemDetails): Item {
  const item = ownItem(t, owner, itemId);
  if (details.note !== undefined) {
    const note = paragraph(details.note, MAX_TEXT.note);
    if (item.kind === "note" && !note) throw new EditError("Write the note first.");
    item.note = note;
  }
  if (details.title !== undefined) item.title = short(details.title, MAX_TEXT.title);
  if (details.alt_text !== undefined && item.kind === "image") item.alt_text = short(details.alt_text, MAX_TEXT.alt);
  return item;
}

/**
 * Fills in the palette of a picture saved without one (a share, a saved link, a read that
 * timed out): the names go first in its tags, and `size`, the picture's size as the browser
 * shows it, replaces the size guessed when it was saved. Returns false, without a change,
 * for a picture that has a palette already, a note or link, another student's item or an
 * unknown id, so one stale entry never fails the rest of a batch.
 */
export function setItemPalette(
  t: Tables,
  owner: Profile,
  itemId: UUID,
  palette: readonly PaletteColor[],
  size?: { width?: number; height?: number },
): boolean {
  const item = t.items.find((candidate) => candidate.id === itemId && candidate.owner_id === owner.id);
  const clean = cleanPalette(palette);
  if (!item || item.kind !== "image" || item.palette.length > 0 || clean.length === 0) return false;
  item.palette = clean;
  item.tags = withPaletteTags(item.tags, clean);
  if (size?.width && size.height) {
    item.width = pixels(size.width, item.width);
    item.height = pixels(size.height, item.height);
  }
  return true;
}

/** The student's link item that a picture can be added to; throws for anything else. */
export function attachableItem(t: Tables, owner: Profile, itemId: UUID): Item {
  const item = ownItem(t, owner, itemId);
  if (item.kind !== "link") throw new EditError("That item has its picture already.");
  return item;
}

export interface AttachedImage {
  storage_path: string;
  width?: number;
  height?: number;
  palette?: PaletteColor[];
}

/**
 * "Add the picture": a link saved without its picture (the site refused, the post was
 * private) becomes a picture. It keeps its address, source, credit and title, so the credit
 * stays with the picture.
 */
export function attachImage(t: Tables, owner: Profile, itemId: UUID, image: AttachedImage): Item {
  const item = attachableItem(t, owner, itemId);
  const palette = cleanPalette(image.palette);
  item.kind = "image";
  item.storage_path = image.storage_path;
  item.width = pixels(image.width, 1600);
  item.height = pixels(image.height, 2000);
  item.palette = palette;
  item.tags = withPaletteTags(item.tags, palette);
  return item;
}

/** Where a card sits on the cutting table, in table px at the default zoom. */
export function placeItem(
  t: Tables,
  owner: Profile,
  itemId: UUID,
  place: { x: number; y: number; rotation?: number },
): Item {
  const item = ownItem(t, owner, itemId);
  Object.assign(item, tablePlace(place, item.canvas_rotation ?? 0));
  return item;
}

/**
 * A place on the cutting table within its limits: the table grows to the right and down, so
 * nothing sits above or left of its corner, and a card tilts at most 15 degrees either way.
 * Without a rotation the card keeps `rotation`.
 */
function tablePlace(
  place: { x: number; y: number; rotation?: number },
  rotation: number,
): Pick<Item, "canvas_x" | "canvas_y" | "canvas_rotation"> {
  if (!Number.isFinite(place.x) || !Number.isFinite(place.y)) throw new EditError("That place is off the table.");
  const tilt = place.rotation !== undefined && Number.isFinite(place.rotation) ? place.rotation : rotation;
  return {
    canvas_x: Math.max(0, Math.min(Math.round(place.x), 100000)),
    canvas_y: Math.max(0, Math.min(Math.round(place.y), 100000)),
    canvas_rotation: Math.round(Math.max(-15, Math.min(15, tilt)) * 10) / 10,
  };
}

/**
 * Tags an item ("Someday", until Someday has its own page). Returns false when it had the
 * tag already. An item keeps MAX_TAGS of the student's own tags.
 */
export function tagItem(t: Tables, owner: Profile, itemId: UUID, tag: string): boolean {
  const item = ownItem(t, owner, itemId);
  const text = tag.trim().slice(0, 40);
  if (!text) throw new EditError("Give the tag a name.");
  if (item.tags.includes(text)) return false;
  if (ownTags(item.tags, item.palette).length >= MAX_TAGS) throw new EditError(`An item keeps ${MAX_TAGS} tags at most.`);
  item.tags = [...item.tags, text];
  return true;
}

/**
 * Adds an item to a project: its references strip (stage null) or one of its stages, last.
 * Returns false when it was there already.
 */
export function linkItem(
  t: Tables,
  owner: Profile,
  itemId: UUID,
  projectId: UUID,
  key: StageKey | null,
  ctx: EditContext,
): boolean {
  const item = ownItem(t, owner, itemId);
  const project = key === null ? ownProject(t, owner, projectId) : ownStage(t, owner, projectId, key).project;
  const links = t.project_items.filter((link) => link.project_id === project.id && link.stage === key);
  if (links.some((link) => link.item_id === item.id)) return false;
  t.project_items.push({
    project_id: project.id,
    item_id: item.id,
    stage: key,
    position: links.reduce((max, link) => Math.max(max, link.position), 0) + 1,
  });
  if (key === "final") syncHero(t, project);
  touch(project, ctx);
  return true;
}

/** How many items one "Add" takes at most. */
export const MAX_ITEMS_PER_ADD = 50;

export interface LinkItemsResult {
  /** Added now. */
  added: number;
  /** In that place already. */
  already: number;
  /** Notes and links sent to a stage: stages hold pictures; they go to the references instead. */
  refused: number;
}

/**
 * "Add from Swatchbook": several items into a project's references (stage null), or into one of
 * its stages. A stage takes pictures only; notes and links are counted as refused. Every id
 * must be the student's own.
 */
export function linkItems(
  t: Tables,
  owner: Profile,
  itemIds: readonly UUID[],
  projectId: UUID,
  key: StageKey | null,
  ctx: EditContext,
): LinkItemsResult {
  if (itemIds.length === 0) throw new EditError("Choose something to add.");
  if (itemIds.length > MAX_ITEMS_PER_ADD) throw new EditError(`Add up to ${MAX_ITEMS_PER_ADD} at a time.`);
  const items = [...new Set(itemIds)].map((id) => ownItem(t, owner, id));
  if (key === null) ownProject(t, owner, projectId);
  else ownStage(t, owner, projectId, key);
  const result: LinkItemsResult = { added: 0, already: 0, refused: 0 };
  for (const item of items) {
    if (key !== null && item.kind !== "image") {
      result.refused++;
      continue;
    }
    if (linkItem(t, owner, item.id, projectId, key, ctx)) result.added++;
    else result.already++;
  }
  return result;
}

/** A stage's links (or the references'), by position, renumbered 1..n. */
function renumberLinks(t: Tables, projectId: UUID, key: StageKey | null): void {
  t.project_items
    .filter((link) => link.project_id === projectId && link.stage === key)
    .sort((a, b) => a.position - b.position)
    .forEach((link, index) => {
      link.position = index + 1;
    });
}

/**
 * "Remove from this stage" (or from the references): the one link goes; the item stays in the
 * Swatchbook. Returns false, with no change, when it was not there.
 */
export function unlinkItem(
  t: Tables,
  owner: Profile,
  itemId: UUID,
  projectId: UUID,
  key: StageKey | null,
  ctx: EditContext,
): boolean {
  const project = key === null ? ownProject(t, owner, projectId) : ownStage(t, owner, projectId, key).project;
  const index = t.project_items.findIndex((link) => link.project_id === project.id && link.item_id === itemId && link.stage === key);
  if (index < 0) return false;
  t.project_items.splice(index, 1);
  renumberLinks(t, project.id, key);
  if (key === "final") syncHero(t, project);
  touch(project, ctx);
  return true;
}

/**
 * Moves a picture within its stage (or the references) to `toIndex` (0 first, clamped).
 * "Use as cover" is a move to 0 in the final stage.
 */
export function moveLinkedItem(
  t: Tables,
  owner: Profile,
  itemId: UUID,
  projectId: UUID,
  key: StageKey | null,
  toIndex: number,
  ctx: EditContext,
): void {
  const project = key === null ? ownProject(t, owner, projectId) : ownStage(t, owner, projectId, key).project;
  const links = t.project_items
    .filter((link) => link.project_id === project.id && link.stage === key)
    .sort((a, b) => a.position - b.position);
  const from = links.findIndex((link) => link.item_id === itemId);
  if (from < 0) throw new EditError("That picture is not in this stage.");
  const [moved] = links.splice(from, 1);
  const to = Number.isFinite(toIndex) ? Math.max(0, Math.min(Math.trunc(toIndex), links.length)) : links.length;
  links.splice(to, 0, moved);
  links.forEach((link, index) => {
    link.position = index + 1;
  });
  if (key === "final") syncHero(t, project);
  touch(project, ctx);
}

/** The stage that shows the project's palette: its template's mood board stage. */
export function paletteStageOf(t: Tables, project: Project): ProjectStage | null {
  const key = templateFor(project.discipline).find((stage) => stage.showsPalette)?.key;
  return key ? (t.project_stages.find((stage) => stage.project_id === project.id && stage.stage === key) ?? null) : null;
}

/** The colors of the pictures in the project's mood board stage (palettePulledFrom); [] without any. */
export function moodPaletteOf(t: Tables, project: Project): PaletteColor[] {
  const stage = paletteStageOf(t, project);
  if (!stage) return [];
  const items = stageImageIds(t, project.id, stage.stage).flatMap((id) => t.items.find((item) => item.id === id) ?? []);
  return palettePulledFrom(items);
}

/** "Use as the project palette": the mood board pictures' colors become the project's named palette. */
export function lockPaletteFromStage(t: Tables, owner: Profile, projectId: UUID, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  const palette = cleanPalette(moodPaletteOf(t, project));
  if (palette.length === 0) throw new EditError("Add pictures to this stage first. Their colors make the palette.");
  project.palette = palette;
  touch(project, ctx);
  return project;
}

/** Takes one color out of the project's palette (by hex); nothing changes when it is not there. */
export function removePaletteColor(t: Tables, owner: Profile, projectId: UUID, hex: string, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  const upper = hex.toUpperCase();
  const kept = project.palette.filter((color) => color.hex.toUpperCase() !== upper);
  if (kept.length !== project.palette.length) {
    project.palette = kept;
    touch(project, ctx);
  }
  return project;
}

/** Takes a tag off an item ("Someday" when it is done waiting). Returns false when it did not have it. */
export function untagItem(t: Tables, owner: Profile, itemId: UUID, tag: string): boolean {
  const item = ownItem(t, owner, itemId);
  const text = tag.trim();
  if (!item.tags.includes(text)) return false;
  item.tags = item.tags.filter((candidate) => candidate !== text);
  return true;
}

/** The tag that puts an item on Someday (Today's list and the Someday page). */
export const SOMEDAY_TAG = "Someday";

/**
 * A picture's new file in place of its old one (a colorway saved again, a re-export): the item
 * keeps its id, title, links and credit; its size and palette follow the new file, its old
 * cut-out goes. Returns the files nothing refers to any more, for the caller to remove.
 */
export function replaceItemImage(
  t: Tables,
  owner: Profile,
  itemId: UUID,
  image: AttachedImage,
): { item: Item; removed: string[] } {
  const item = ownItem(t, owner, itemId);
  if (item.kind !== "image") throw new EditError("Only a picture's file can be replaced.");
  const removed = [item.storage_path, item.cutout_path].filter((path): path is string => Boolean(path) && path !== image.storage_path);
  const palette = cleanPalette(image.palette);
  const own = ownTags(item.tags, item.palette);
  item.storage_path = image.storage_path;
  item.cutout_path = null;
  item.width = pixels(image.width, item.width);
  item.height = pixels(image.height, item.height);
  item.palette = palette;
  item.tags = withPaletteTags(own, palette);
  return { item, removed };
}

/**
 * The picture's background-removed copy (the portfolio generator's "Remove background"),
 * saved as `storagePath`. Returns the previous cut-out's file, for the caller to remove.
 */
export function setItemCutout(t: Tables, owner: Profile, itemId: UUID, storagePath: string): string | null {
  const item = ownItem(t, owner, itemId);
  if (item.kind !== "image" || !item.storage_path) throw new EditError("Only a stored picture can have its background removed.");
  if (!storagePath.startsWith(`${owner.id}/${item.id}-cutout-`)) throw new EditError("That file is not yours to save.");
  const previous = item.cutout_path;
  item.cutout_path = storagePath;
  return previous && previous !== storagePath ? previous : null;
}

/** "Restore background": the cut-out goes, the photo shows again. Returns its file, for the caller to remove. */
export function clearItemCutout(t: Tables, owner: Profile, itemId: UUID): string | null {
  const item = ownItem(t, owner, itemId);
  const previous = item.cutout_path;
  item.cutout_path = null;
  return previous;
}

// ---------------------------------------------------------------------------------------
// Tech packs
// ---------------------------------------------------------------------------------------

export interface TechPackInput {
  look_name: string;
  sizes: string[];
  sample_size: string;
  measurements: Measurement[];
  bom: BomLine[];
  flats: { front: UUID | null; back: UUID | null; callouts: FlatCallout[] };
}

/** Saves the project's tech pack as the builder holds it, creating it the first time. */
export function saveTechPack(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  input: TechPackInput,
  ctx: EditContext,
): TechPack {
  const project = ownProject(t, owner, projectId);
  const sizes = [...new Set(input.sizes.map((size) => size.trim()).filter(Boolean))];
  if (sizes.length === 0) throw new EditError("A tech pack needs at least one size.");
  // Flats are the student's own items, or none.
  const flat = (id: UUID | null) => (id && t.items.some((item) => item.id === id && item.owner_id === owner.id) ? id : null);
  const existing = t.tech_packs.find((pack) => pack.project_id === project.id);
  const pack: TechPack = {
    id: existing?.id ?? ctx.newId(),
    project_id: project.id,
    look_name: input.look_name.trim().slice(0, 120),
    sizes,
    sample_size: sizes.includes(input.sample_size) ? input.sample_size : sizes[Math.floor((sizes.length - 1) / 2)],
    measurements: input.measurements,
    bom: input.bom,
    flats: { front: flat(input.flats.front), back: flat(input.flats.back), callouts: input.flats.callouts },
    updated_at: ctx.now,
  };
  if (existing) t.tech_packs[t.tech_packs.indexOf(existing)] = pack;
  else t.tech_packs.push(pack);
  touch(project, ctx);
  return pack;
}
