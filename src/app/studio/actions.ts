"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import { fileHref, IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/files";
import { IMAGE_TOO_LARGE, IMAGE_TYPE_REFUSED, MAX_TEXT, SAVE_FAILED } from "@/lib/saving";
import { readTables, removeUpload, saveUpload, writeTables } from "@/lib/store/db";
import * as edits from "@/lib/store/edits";
import type { Tables } from "@/lib/store/tables";
import type { Profile } from "@/lib/types";
import { workbenchHref } from "@/lib/studio-nav";

// Every Studio edit, saved to the local store (docs/BUILD_PLAN.md, L0). Each action checks
// its input (these are public endpoints, whatever the UI sends), runs one change from
// src/lib/store/edits.ts as the signed-in student, and refreshes every page, so the Studio
// and the public portfolio show the change on the next render. They answer with an
// ActionResult instead of throwing, so the screen can say what went wrong in a toast.
//
// Client components call them directly; the screens keep their own state for an instant
// response and use the result only to report a failure (or, for a new project or an upload,
// to learn the new id).

export type ActionResult<T = null> = { ok: true; value: T } | { ok: false; error: string };


/** Runs one change as the signed-in student and refreshes the pages that show it. */
async function edit<T>(
  change: (t: Tables, owner: Profile, ctx: edits.EditContext) => T | Promise<T>,
): Promise<ActionResult<T>> {
  const username = await currentStudentUsername();
  const ctx = edits.editContext();
  try {
    const value = await writeTables((t) => change(t, studentOf(t, username), ctx));
    // The Studio and the public pages both read the store; one change can show on any of them.
    revalidatePath("/", "layout");
    return { ok: true, value };
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
}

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

/** Publishes, or updates the page of a published project. Returns the public page. */
export async function publishProject(projectId: string) {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return edit((t, owner, ctx) => {
    const project = edits.publishProject(t, owner, id, ctx);
    return { publicHref: `/${owner.username}/${project.slug}` };
  });
}

export async function unpublishProject(projectId: string) {
  const id = parse(Id, projectId);
  if (!id) return INVALID;
  return edit((t, owner, ctx) => {
    edits.unpublishProject(t, owner, id, ctx);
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

/** A stage's text: the brief, or a stage summary. Blank text clears it. */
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

/** A saved item as the screens need it: its id, and where its image loads from. */
export interface SavedItem {
  id: string;
  imageSrc: string | null;
}

const ImageMeta = z.object({
  source: z.enum(["upload", "camera"]).default("upload"),
  /** The project it goes to, if any: its references strip, or a stage. */
  projectId: Id.optional(),
  stage: StageKey.nullable().optional(),
  note: z.string().max(MAX_TEXT.note).optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
  width: Finite.positive().optional(),
  height: Finite.positive().optional(),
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

/**
 * Saves one image to the Swatchbook (a capture, a picture dropped on the page, an upload to
 * a stage), and adds it to a project when `projectId` is set: to `stage`, or to the
 * references strip without one. One image per call, so a phone photo fits the request limit.
 *
 * Form fields: `file`, and optionally `source` ("upload" or "camera"), `projectId`, `stage`,
 * `note`, `tags` (repeated), `width` and `height` (the image's pixel size, read in the
 * browser), `x`, `y` and `rotation` (a place on the cutting table).
 */
export async function uploadImage(form: FormData): Promise<ActionResult<SavedItem>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to save." };
  const extension = IMAGE_TYPES[file.type];
  if (!extension) return { ok: false, error: IMAGE_TYPE_REFUSED };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: IMAGE_TOO_LARGE };
  const meta = parse(ImageMeta, {
    source: formText(form, "source"),
    projectId: formText(form, "projectId"),
    stage: formText(form, "stage") ?? null,
    note: formText(form, "note"),
    tags: form.getAll("tags").filter((tag): tag is string => typeof tag === "string"),
    width: formNumber(form, "width"),
    height: formNumber(form, "height"),
    x: formNumber(form, "x"),
    y: formNumber(form, "y"),
    rotation: formNumber(form, "rotation"),
  });
  if (!meta) return INVALID;

  const username = await currentStudentUsername();
  const itemId = crypto.randomUUID();
  let storagePath: string;
  try {
    // The owner's id names the folder.
    const ownerId = studentOf(await readTables(), username).id;
    storagePath = await saveUpload(ownerId, itemId, extension, new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }

  const result = await edit((t, owner, ctx) => {
    const item = edits.addItem(
      t,
      owner,
      {
        id: itemId,
        kind: "image",
        title: null,
        note: meta.note,
        storage_path: storagePath,
        source: meta.source,
        tags: meta.tags,
        width: meta.width,
        height: meta.height,
        canvas:
          meta.x !== undefined && meta.y !== undefined ? { x: meta.x, y: meta.y, rotation: meta.rotation ?? 0 } : null,
      },
      ctx,
    );
    if (meta.projectId) edits.linkItem(t, owner, item.id, meta.projectId, meta.stage ?? null, ctx);
    return { id: item.id, imageSrc: fileHref(item.storage_path) };
  });
  // Nothing refers to the file when the item was not saved.
  if (!result.ok) await removeUpload(storagePath).catch(() => undefined);
  return result;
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

/** Saves a link or a note to the Swatchbook, and to a project's references when `projectId` is set. */
export async function saveTextItem(input: z.input<typeof TextItem>): Promise<ActionResult<SavedItem>> {
  const data = parse(TextItem, input);
  if (!data) return INVALID;
  if (data.kind === "link" && !data.url) return { ok: false, error: "Paste a full web address." };
  if (data.kind === "note" && !data.note?.trim()) return { ok: false, error: "Write the note first." };
  return edit((t, owner, ctx) => {
    const item = edits.addItem(
      t,
      owner,
      {
        kind: data.kind,
        note: data.note,
        url: data.url,
        // A note typed in the Studio: "upload" is the closest source.
        source: data.kind === "link" ? "web" : "upload",
        source_label: data.sourceLabel,
        tags: data.tags,
        width: data.kind === "link" ? 1080 : 1140,
        height: data.kind === "link" ? 720 : 720,
        canvas: data.x !== undefined && data.y !== undefined ? { x: data.x, y: data.y, rotation: data.rotation ?? 0 } : null,
      },
      ctx,
    );
    if (data.projectId) edits.linkItem(t, owner, item.id, data.projectId, null, ctx);
    return { id: item.id, imageSrc: null };
  });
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
