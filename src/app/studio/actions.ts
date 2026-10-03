"use server";

import * as z from "zod";
import { MAX_PALETTE, paletteFromHexes } from "@/lib/palette";
import { imageProblem, MAX_TEXT } from "@/lib/saving";
import * as edits from "@/lib/store/edits";
import { readTables } from "@/lib/store/db";
import { itemUsage, type ItemUsage } from "@/lib/store/edits-delete";
import {
  deleteGeneratedAsset,
  deleteItemWithFiles,
  deleteProjectWithFiles,
  editAsStudent as edit,
  publishWithFiles,
  savedItemOf,
  storeAttachedImage,
  storeImageItem,
  storeLinkItem,
  storeNoteItem,
  storeReplacedImage,
  unpublishWithFiles,
} from "@/lib/store/student";
import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/session";
import { syncPortfolioProjects } from "@/lib/store/portfolio-files";
import type { ItemKind, PaletteColor } from "@/lib/types";
import { workbenchHref } from "@/lib/studio-nav";

// Every Studio edit, saved to the local store (docs/BUILD_PLAN.md, L0). Each action checks
// its input (these are public endpoints, whatever the UI sends), runs one change from
// src/lib/store/edits.ts as the signed-in student (src/lib/store/student.ts, which also
// refreshes every page, so the Studio and the public portfolio show the change on the next
// render), and answers with an ActionResult instead of throwing, so the screen can say what
// went wrong in a toast. Only actions are exported from here: every export of a "use server"
// file is a public endpoint, so the shared save helpers live in src/lib/store/student.ts.
//
// Client components call them directly; the screens keep their own state for an instant
// response and use the result only to report a failure (or, for a new project or an upload,
// to learn the new id). Never await one inside a transition: it holds back navigation.

export type ActionResult<T = null> = { ok: true; value: T } | { ok: false; error: string };

/** Checks an action's input; a failed check answers like a failed edit. */
function parse<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> | null {
  const result = schema.safeParse(value);
  return result.success ? result.data : null;
}

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);
const StageKey = z.string().regex(/^[a-z0-9_]{1,40}$/);
const Finite = z.number().finite();

// ---------------------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------------------

/** "New project": returns the new project's id and its Workbench address. */
export async function createProject(input: { title: string; color: string }) {
  const data = parse(z.object({ title: z.string().max(400), color: z.string().max(16) }), input);
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    const project = edits.createProject(t, owner, data, ctx);
    return { id: project.id, href: workbenchHref(project.id) };
  });
}

export async function renameProject(projectId: string, title: string) {
  const data = parse(z.object({ projectId: Id, title: z.string().max(400) }), { projectId, title });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.renameProject(t, owner, data.projectId, data.title, ctx);
    return null;
  });
}

/**
 * Publishes, or updates the page of a published project ("Update portfolio page": the checks
 * again, the cover, and the portfolio folder's copies brought in step). Returns the public page.
 */
export async function publishProject(projectId: string) {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return publishWithFiles(id);
}

/** Takes the page offline and removes its portfolio copies. */
export async function unpublishProject(projectId: string) {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return unpublishWithFiles(id);
}

const ProjectDetails = z.object({
  title: z.string().max(400).optional(),
  description: z.string().max(400).nullable().optional(),
  color: z.string().max(16).optional(),
  dueDate: z.string().max(20).nullable().optional(),
  lookCount: z.number().int().min(0).max(1000).nullable().optional(),
});

/**
 * "Project details": name, one line, color, due date and looks planned. Only the fields sent
 * change; null or "" clears the line, the due date and the looks.
 */
export async function updateProjectDetails(projectId: string, details: z.input<typeof ProjectDetails>): Promise<ActionResult> {
  const data = parse(z.object({ projectId: Id, details: ProjectDetails }), { projectId, details });
  if (!data) return INVALID;
  const { title, description, color, dueDate, lookCount } = data.details;
  return edit((t, owner, ctx) => {
    edits.updateProjectDetails(
      t,
      owner,
      data.projectId,
      { title, description, color, due_date: dueDate, look_count: lookCount === 0 ? null : lookCount },
      ctx,
    );
    return null;
  });
}

/** "Mark as finished" (true) or "Move back to in progress" (false). */
export async function setProjectFinished(projectId: string, finished: boolean): Promise<ActionResult> {
  const data = parse(z.object({ projectId: Id, finished: z.boolean() }), { projectId, finished });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.setProjectStatus(t, owner, data.projectId, data.finished ? "archived" : "active", ctx);
    return null;
  });
}

/**
 * "Delete project", after the confirm (WorkbenchProjectView.footprint): the project and its
 * work go, its portfolio page goes offline; Swatchbook items stay. Returns its title.
 */
export async function deleteProject(projectId: string): Promise<ActionResult<{ title: string }>> {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return deleteProjectWithFiles(id);
}

/** "Use as the project palette": the mood board pictures' colors become the project's palette. */
export async function lockProjectPalette(projectId: string): Promise<ActionResult> {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return edit((t, owner, ctx) => {
    edits.lockPaletteFromStage(t, owner, id, ctx);
    return null;
  });
}

/** Takes one color out of the project's palette. */
export async function removeProjectPaletteColor(projectId: string, hex: string): Promise<ActionResult> {
  const data = parse(z.object({ projectId: Id, hex: z.string().regex(/^#[0-9a-f]{6}$/i) }), { projectId, hex });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.removePaletteColor(t, owner, data.projectId, data.hex, ctx);
    return null;
  });
}

/** The portfolio generator's template choice. */
export async function chooseTemplate(projectId: string, template: string) {
  const data = parse(z.object({ projectId: Id, template: z.string().max(20) }), { projectId, template });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.setTemplate(t, owner, data.projectId, data.template, ctx);
    return null;
  });
}

/** Puts a project first on the portfolio (Today's insight action). */
export async function moveProjectToFront(projectId: string) {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return edit((t, owner, ctx) => {
    edits.moveProjectToFront(t, owner, id, ctx);
    return null;
  });
}

// ---------------------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------------------

export async function setChecklistItem(projectId: string, stage: string, index: number, done: boolean) {
  const data = parse(
    z.object({ projectId: Id, stage: StageKey, index: z.number().int().min(0).max(200), done: z.boolean() }),
    { projectId, stage, index, done },
  );
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.setChecklistItem(t, owner, data.projectId, data.stage, data.index, data.done, ctx);
    return null;
  });
}

export async function setStageDone(projectId: string, stage: string, done: boolean) {
  const data = parse(z.object({ projectId: Id, stage: StageKey, done: z.boolean() }), { projectId, stage, done });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.setStageDone(t, owner, data.projectId, data.stage, data.done, ctx);
    return null;
  });
}

/** A stage's chapter title on the portfolio page; empty clears it. */
export async function saveStageTitle(projectId: string, stage: string, title: string): Promise<ActionResult> {
  const data = parse(z.object({ projectId: Id, stage: StageKey, title: z.string().max(200) }), { projectId, stage, title });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.setStageTitle(t, owner, data.projectId, data.stage, data.title, ctx);
    return null;
  });
}

/** A stage's text: the brief, or a stage's notes. Blank text clears it. */
export async function saveStageBody(projectId: string, stage: string, body: string) {
  const data = parse(z.object({ projectId: Id, stage: StageKey, body: z.string().max(MAX_TEXT.brief) }), {
    projectId,
    stage,
    body,
  });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    edits.setStageBody(t, owner, data.projectId, data.stage, data.body, ctx);
    return null;
  });
}

// ---------------------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------------------

/** A saved item as the screens need it. */
export interface SavedItem {
  id: string;
  kind: ItemKind;
  /** Where its picture loads from (/api/files/...); null for a note, or a link saved without its picture. */
  imageSrc: string | null;
  /** Its size in pixels, as saved: the cutting table card keeps its proportions. */
  width: number;
  height: number;
  /** The named palette saved with it, most used first; [] until its colors are read. */
  palette: PaletteColor[];
  /**
   * Who to credit: a research save's credit line, else the source label (the pinner, "@handle"
   * or the site's name); null when there is none.
   */
  credit: string | null;
  /**
   * Where it came from, as a name for "Pinterest, <pinner>": "Pinterest", "Instagram", or a
   * page's site ("vogue.com"); null for an upload, a capture or a note. Not the Swatchbook
   * card's SwatchItemView.site (src/lib/data/studio.ts), which is always the page's host
   * ("pinterest.com").
   */
  site: string | null;
}

/** A saved link: the item, and the sentence to show when its picture could not be fetched. */
export interface SavedLink {
  item: SavedItem;
  /** Why the link was saved without its picture (LINK_PROBLEM_TEXT); null when the picture came with it. */
  notice: string | null;
}

/** A color as the browser read it: "#8E3328". The server names it (paletteFromHexes). */
const HexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

const ImageMeta = z.object({
  source: z.enum(["upload", "camera"]).default("upload"),
  /** The project it goes to, if any: its references strip, or a stage. */
  projectId: Id.optional(),
  stage: StageKey.nullable().optional(),
  note: z.string().max(MAX_TEXT.note).optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
  width: Finite.positive().optional(),
  height: Finite.positive().optional(),
  /** The colors read in the browser, most used first. */
  palette: z.array(HexColor).max(MAX_PALETTE * 2).optional(),
  /** Where it lands on the cutting table. */
  x: Finite.optional(),
  y: Finite.optional(),
  rotation: Finite.optional(),
});

function formNumber(form: FormData, name: string): number | undefined {
  const raw = form.get(name);
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function formText(form: FormData, name: string): string | undefined {
  const raw = form.get(name);
  return typeof raw === "string" && raw !== "" ? raw : undefined;
}

function formTexts(form: FormData, name: string): string[] {
  return form.getAll(name).filter((value): value is string => typeof value === "string");
}

/**
 * Saves one image to the Swatchbook (a capture, a picture dropped on the page, an upload to
 * a stage), and adds it to a project when `projectId` is set: to `stage`, or to the
 * references strip without one. One image per call, so a phone photo fits the request limit.
 *
 * Form fields: `file`, and optionally `source` ("upload" or "camera"), `projectId`, `stage`,
 * `note`, `tags` (repeated), `width` and `height` (the image's pixel size, read in the
 * browser), `palette` (repeated hexes read in the browser, most used first: appendImageFacts
 * in src/lib/image-prep.ts sets these), `x`, `y` and `rotation` (a place on the cutting
 * table). The palette's names go first in the item's tags.
 */
export async function uploadImage(form: FormData): Promise<ActionResult<SavedItem>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to save." };
  // A quick answer for an obvious refusal; storeImageItem checks the bytes themselves.
  const problem = imageProblem(file);
  if (problem) return { ok: false, error: problem };
  const meta = parse(ImageMeta, {
    source: formText(form, "source"),
    projectId: formText(form, "projectId"),
    stage: formText(form, "stage") ?? null,
    note: formText(form, "note"),
    tags: formTexts(form, "tags"),
    width: formNumber(form, "width"),
    height: formNumber(form, "height"),
    palette: formTexts(form, "palette"),
    x: formNumber(form, "x"),
    y: formNumber(form, "y"),
    rotation: formNumber(form, "rotation"),
  });
  if (!meta) return INVALID;
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return INVALID;
  }
  return storeImageItem({
    bytes,
    source: meta.source,
    fileName: file.name,
    note: meta.note,
    tags: meta.tags,
    palette: meta.palette,
    width: meta.width,
    height: meta.height,
    projectId: meta.projectId,
    stage: meta.stage ?? null,
    canvas: meta.x !== undefined && meta.y !== undefined ? { x: meta.x, y: meta.y, rotation: meta.rotation ?? 0 } : null,
  });
}

const TextItem = z.object({
  kind: z.enum(["link", "note"]),
  url: z.url({ protocol: /^https?$/ }).max(MAX_TEXT.link).optional(),
  note: z.string().max(MAX_TEXT.note).optional(),
  sourceLabel: z.string().max(120).optional(),
  projectId: Id.optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
  x: Finite.optional(),
  y: Finite.optional(),
  rotation: Finite.optional(),
});

/**
 * Saves a note to the Swatchbook, and to a project's references when `projectId` is set.
 * A link saved here keeps only its address; saveLink also fetches its picture and credit.
 */
export async function saveTextItem(input: z.input<typeof TextItem>): Promise<ActionResult<SavedItem>> {
  const data = parse(TextItem, input);
  if (!data) return INVALID;
  const canvas = data.x !== undefined && data.y !== undefined ? { x: data.x, y: data.y, rotation: data.rotation ?? 0 } : null;
  if (data.kind === "note") {
    return storeNoteItem({ note: data.note ?? "", projectId: data.projectId, tags: data.tags, canvas });
  }
  if (!data.url) return { ok: false, error: "Paste a full web address." };
  const url = data.url;
  return edit((t, owner, ctx) => {
    const item = edits.addItem(
      t,
      owner,
      {
        kind: "link",
        note: data.note,
        url,
        source: "web",
        source_label: data.sourceLabel,
        tags: data.tags,
        width: 1080,
        height: 720,
        canvas,
      },
      ctx,
    );
    if (data.projectId) edits.linkItem(t, owner, item.id, data.projectId, null, ctx);
    return savedItemOf(item);
  });
}

const LinkInput = z.object({
  /** Raw text: a share sheet sends "Title https://pin.it/x"; the first address in it counts. */
  url: z.string().trim().min(1).max(MAX_TEXT.link),
  note: z.string().max(MAX_TEXT.note).optional(),
  projectId: Id.optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
  x: Finite.optional(),
  y: Finite.optional(),
  rotation: Finite.optional(),
});

/**
 * "Paste a link": saves it with the picture behind it (a Pinterest pin, an Instagram post,
 * a page's preview image) and its credit. `item` is a picture when one came back, else a
 * link, with `notice` saying why and that the student can add the picture (attachImage).
 * Refused, with nothing saved, only for text that is not a link or an address Notch must not
 * open (a private network). Fetching takes up to 15 seconds: show "Saving" meanwhile.
 */
export async function saveLink(input: z.input<typeof LinkInput>): Promise<ActionResult<SavedLink>> {
  const data = parse(LinkInput, input);
  if (!data) return INVALID;
  return storeLinkItem({
    url: data.url,
    note: data.note,
    projectId: data.projectId,
    tags: data.tags,
    canvas: data.x !== undefined && data.y !== undefined ? { x: data.x, y: data.y, rotation: data.rotation ?? 0 } : null,
  });
}

/**
 * "Add the picture" for a link saved without one: the student's own file (a screenshot)
 * becomes the item's picture, which keeps the link's address, credit and title. Form
 * fields: `file`, and optionally `width`, `height` and `palette` (appendImageFacts).
 */
export async function attachImage(itemId: string, form: FormData): Promise<ActionResult<SavedItem>> {
  const id = parse(Id, itemId);
  if (!id) return INVALID;
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to save." };
  const problem = imageProblem(file);
  if (problem) return { ok: false, error: problem };
  const meta = parse(ImageMeta.pick({ width: true, height: true, palette: true }), {
    width: formNumber(form, "width"),
    height: formNumber(form, "height"),
    palette: formTexts(form, "palette"),
  });
  if (!meta) return INVALID;
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return INVALID;
  }
  return storeAttachedImage(id, { bytes, ...meta });
}

const Details = z.object({
  title: z.string().max(MAX_TEXT.title).nullable().optional(),
  alt_text: z.string().max(MAX_TEXT.alt).nullable().optional(),
  note: z.string().max(MAX_TEXT.note).nullable().optional(),
});

/**
 * "Edit details": an item's title, its description of the picture (alt_text, images only;
 * public pages read it out) and its note. A field left out stays as it is; "" or null
 * clears it (a note item's text cannot be cleared). Answers with the details as saved.
 */
export async function editItemDetails(itemId: string, details: z.input<typeof Details>) {
  const data = parse(z.object({ itemId: Id, details: Details }), { itemId, details });
  if (!data) return INVALID;
  return edit((t, owner) => {
    const item = edits.editItemDetails(t, owner, data.itemId, data.details);
    return { title: item.title, alt_text: item.alt_text, note: item.note };
  });
}

const PaletteEntries = z
  .array(
    z.object({
      itemId: Id,
      hexes: z.array(HexColor).min(1).max(MAX_PALETTE * 2),
      width: Finite.positive().optional(),
      height: Finite.positive().optional(),
    }),
  )
  .min(1)
  .max(8);

/**
 * Fills in the palettes of pictures saved without one (shares, saved links, reads that timed
 * out), read in the browser (readPalettes in src/lib/image-prep.ts): at most 8 per call, one
 * call per visit. The server names the colors. Pictures that have a palette already, or are
 * not the student's, are skipped, never refused; `saved` lists the ones filled in. A size
 * given replaces the one guessed when the picture was saved.
 */
export async function saveItemPalettes(entries: z.input<typeof PaletteEntries>) {
  const data = parse(PaletteEntries, entries);
  if (!data) return INVALID;
  return edit((t, owner) => ({
    saved: data.flatMap((entry) => {
      const palette = paletteFromHexes(entry.hexes);
      return edits.setItemPalette(t, owner, entry.itemId, palette, entry)
        ? [{ id: entry.itemId, palette }]
        : [];
    }),
  }));
}

/** Where a card sits on the cutting table. */
export async function moveItem(itemId: string, x: number, y: number, rotation?: number) {
  const data = parse(z.object({ itemId: Id, x: Finite, y: Finite, rotation: Finite.optional() }), {
    itemId,
    x,
    y,
    rotation,
  });
  if (!data) return INVALID;
  return edit((t, owner) => {
    edits.placeItem(t, owner, data.itemId, data);
    return null;
  });
}

/**
 * Adds a Swatchbook item to a project: its references strip, or one of its stages. `added`
 * is false when it was there already.
 */
export async function addItemToProject(itemId: string, projectId: string, stage: string | null = null) {
  const data = parse(z.object({ itemId: Id, projectId: Id, stage: StageKey.nullable() }), { itemId, projectId, stage });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => ({
    added: edits.linkItem(t, owner, data.itemId, data.projectId, data.stage, ctx),
  }));
}

/** Tags an item ("Someday"). `added` is false when it had the tag already. */
export async function tagItem(itemId: string, tag: string) {
  const data = parse(z.object({ itemId: Id, tag: z.string().max(40) }), { itemId, tag });
  if (!data) return INVALID;
  return edit((t, owner) => ({ added: edits.tagItem(t, owner, data.itemId, data.tag) }));
}

// ---------------------------------------------------------------------------------------
// Tech packs
// ---------------------------------------------------------------------------------------

const Size = z.string().trim().min(1).max(12);

const TechPackInput = z.object({
  look_name: z.string().max(200),
  sizes: z.array(Size).min(1).max(12),
  sample_size: z.string().max(12),
  measurements: z
    .array(
      z.object({
        code: z.string().max(4),
        name: z.string().max(120),
        values: z.record(z.string().max(12), Finite.min(0).max(1000).optional()),
        tolerance: Finite.min(0).max(100),
      }),
    )
    .max(60),
  bom: z.array(z.object({ item: z.string().max(120), details: z.string().max(300), qty: z.string().max(40) })).max(60),
  flats: z.object({
    front: Id.nullable(),
    back: Id.nullable(),
    callouts: z
      .array(
        z.object({
          flat: z.enum(["front", "back"]),
          x: Finite.min(0).max(1),
          y: Finite.min(0).max(1),
          label: z.string().max(80),
        }),
      )
      .max(80),
  }),
});

/** Saves the tech pack as the builder holds it (it autosaves as the student types). */
export async function saveTechPack(projectId: string, pack: z.input<typeof TechPackInput>) {
  const data = parse(z.object({ projectId: Id, pack: TechPackInput }), { projectId, pack });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => {
    const saved = edits.saveTechPack(t, owner, data.projectId, data.pack, ctx);
    return { updatedAt: saved.updated_at };
  });
}

// ---------------------------------------------------------------------------------------
// What the tools made
// ---------------------------------------------------------------------------------------

/**
 * "Remove" under "Made from this project" on the Workbench: deletes a motion ad (or another
 * generated asset) of the student's own project, and its file.
 */
export async function removeGeneratedAsset(assetId: string) {
  const id = parse(Id, assetId);
  if (!id) return INVALID;
  return deleteGeneratedAsset(id);
}

// ---------------------------------------------------------------------------------------
// Pictures in a project (round 3, M6)
// ---------------------------------------------------------------------------------------

/** After an edit of a published project's pictures: its portfolio copies follow (removed pictures go). */
async function syncIfPublished<T>(result: ActionResult<T>, projectId: string): Promise<ActionResult<T>> {
  if (result.ok) await syncPortfolioProjects([projectId]);
  return result;
}

const ItemIds = z.array(Id).min(1).max(edits.MAX_ITEMS_PER_ADD).refine((ids) => new Set(ids).size === ids.length);

/**
 * "Add from Swatchbook": items into a project's references (stage null) or one of its stages.
 * A stage takes pictures only: notes and links sent to a stage are counted as refused.
 */
export async function addItemsToProject(itemIds: string[], projectId: string, stage: string | null): Promise<ActionResult<edits.LinkItemsResult>> {
  const data = parse(z.object({ itemIds: ItemIds, projectId: Id, stage: StageKey.nullable() }), { itemIds, projectId, stage });
  if (!data) return INVALID;
  return edit((t, owner, ctx) => edits.linkItems(t, owner, data.itemIds, data.projectId, data.stage, ctx));
}

/** "Remove from this stage" (or from the references); the item stays in the Swatchbook. */
export async function removeItemFromProject(itemId: string, projectId: string, stage: string | null): Promise<ActionResult<{ removed: boolean }>> {
  const data = parse(z.object({ itemId: Id, projectId: Id, stage: StageKey.nullable() }), { itemId, projectId, stage });
  if (!data) return INVALID;
  const result = await edit((t, owner, ctx) => ({ removed: edits.unlinkItem(t, owner, data.itemId, data.projectId, data.stage, ctx) }));
  return syncIfPublished(result, data.projectId);
}

/** Moves a picture within its stage (or the references); "Use as cover" is a move to 0 in the final stage. */
export async function moveItemInProject(itemId: string, projectId: string, stage: string | null, toIndex: number): Promise<ActionResult> {
  const data = parse(z.object({ itemId: Id, projectId: Id, stage: StageKey.nullable(), toIndex: z.number().int().min(0).max(500) }), {
    itemId,
    projectId,
    stage,
    toIndex,
  });
  if (!data) return INVALID;
  const result = await edit((t, owner, ctx) => {
    edits.moveLinkedItem(t, owner, data.itemId, data.projectId, data.stage, data.toIndex, ctx);
    return null;
  });
  return syncIfPublished(result, data.projectId);
}

// ---------------------------------------------------------------------------------------
// Deleting an item, Someday, replacing a picture
// ---------------------------------------------------------------------------------------

/** What deleting an item would touch, for the confirm. Reads only. */
export async function itemDeletionPreview(itemId: string): Promise<ActionResult<ItemUsage>> {
  const id = parse(Id, itemId);
  if (!id) return INVALID;
  try {
    const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
    return { ok: true, value: itemUsage(t, studentOf(t, username), id) };
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "That did not load. Try again." };
  }
}

/** "Delete from Swatchbook", after the confirm: the item, its files and what cannot exist without it. */
export async function deleteItem(itemId: string): Promise<ActionResult> {
  const id = parse(Id, itemId);
  if (!id) return INVALID;
  return deleteItemWithFiles(id);
}

/** "Someday": tags an item so it waits on Today's Someday list (true), or takes it off (false). */
export async function setSomeday(itemId: string, someday: boolean): Promise<ActionResult<{ changed: boolean }>> {
  const data = parse(z.object({ itemId: Id, someday: z.boolean() }), { itemId, someday });
  if (!data) return INVALID;
  return edit((t, owner) => ({
    changed: data.someday ? edits.tagItem(t, owner, data.itemId, edits.SOMEDAY_TAG) : edits.untagItem(t, owner, data.itemId, edits.SOMEDAY_TAG),
  }));
}

/**
 * A picture's new file in place of its old one (a colorway saved again): the item keeps its id,
 * title and links. Form fields: `file`, and optionally `width`, `height` and `palette`.
 */
export async function replaceItemImage(itemId: string, form: FormData): Promise<ActionResult<SavedItem>> {
  const id = parse(Id, itemId);
  if (!id) return INVALID;
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to save." };
  const problem = imageProblem(file);
  if (problem) return { ok: false, error: problem };
  const meta = parse(ImageMeta.pick({ width: true, height: true, palette: true }), {
    width: formNumber(form, "width"),
    height: formNumber(form, "height"),
    palette: formTexts(form, "palette"),
  });
  if (!meta) return INVALID;
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return INVALID;
  }
  return storeReplacedImage(id, { bytes, ...meta });
}
