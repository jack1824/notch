import "server-only";

import { revalidatePath } from "next/cache";
import type { ActionResult, SavedItem, SavedLink } from "@/app/studio/actions";
import { currentStudentUsername } from "../data/persona";
import { studentOf } from "../data/studio";
import { fileHref, MAX_IMAGE_BYTES } from "../files";
import { LinkError, previewLink, sniffImage, type LinkPreview } from "../link-preview";
import { paletteFromHexes } from "../palette";
import { IMAGE_TOO_LARGE, IMAGE_TYPE_REFUSED, LINK_PROBLEM_TEXT, SAVE_FAILED } from "../saving";
import type { Item, ItemSource, Profile, StageKey } from "../types";
import { readTables, removeUpload, saveUpload, writeTables } from "./db";
import * as edits from "./edits";
import type { Tables } from "./tables";

// Saving as the signed-in student, for the Studio's server actions (src/app/studio/actions.ts)
// and the share target's route (src/app/share-target/receive/route.ts). Server only, and not
// a "use server" file: every export of one becomes a public endpoint, and these trust their
// input (the callers check it).
//
// Each runs one edit from ./edits.ts inside the store's write queue as the student, refreshes
// every page (the Studio and the public pages both read the store) and answers with an
// ActionResult instead of throwing. Files and link previews are fetched before the queue, so
// a slow network never holds back other saves; a file whose item does not save is removed.

/** Runs one change as the signed-in student and refreshes the pages that show it. */
export async function editAsStudent<T>(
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

/** A saved item as the screens need it. */
export function savedItemOf(item: Item): SavedItem {
  return {
    id: item.id,
    kind: item.kind,
    imageSrc: fileHref(item.storage_path),
    width: item.width,
    height: item.height,
    palette: item.palette,
  };
}

/** Where it goes besides the Swatchbook, and where it lands on the cutting table. */
interface Placement {
  /** A project's references strip, or `stage` of it. */
  projectId?: string;
  stage?: StageKey | null;
  tags?: string[];
  note?: string | null;
  /** null or left out: the cutting table's first-placement grid places it. */
  canvas?: { x: number; y: number; rotation: number } | null;
}

/** The signed-in student's id, which names their uploads folder. */
async function studentId(): Promise<string> {
  return studentOf(await readTables(), await currentStudentUsername()).id;
}

type CheckedImage =
  | { ok: true; extension: string; width: number | null; height: number | null }
  | { ok: false; error: string };

/** The picture's bytes checked: a JPEG, PNG, WebP, GIF or AVIF up to 15 MB, whatever it claimed to be. */
function checkImage(bytes: Uint8Array): CheckedImage {
  if (bytes.byteLength === 0) return { ok: false, error: "Choose an image to save." };
  if (bytes.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: IMAGE_TOO_LARGE };
  const sniffed = sniffImage(bytes);
  if (!sniffed) return { ok: false, error: IMAGE_TYPE_REFUSED };
  return { ok: true, extension: sniffed.extension, width: sniffed.width, height: sniffed.height };
}

export interface StoreImageInput extends Placement {
  bytes: Uint8Array;
  source: ItemSource;
  sourceLabel?: string | null;
  /** The page it came from (a shared link), kept as its credit's address. */
  url?: string | null;
  title?: string | null;
  /** The colors the browser read, most used first, as hexes: the server names them (paletteFromHexes). */
  palette?: readonly string[];
  /** The size the browser shows it at; else read from the file (EXIF rotation applied). */
  width?: number;
  height?: number;
}

/**
 * Saves one picture to the Swatchbook (an upload, a capture, a picture shared to Notch), and
 * to a project when `projectId` is set. Its type comes from its bytes, never the name or the
 * type it was sent with: anything but a JPEG, PNG, WebP, GIF or AVIF is refused.
 */
export async function storeImageItem(input: StoreImageInput): Promise<ActionResult<SavedItem>> {
  const checked = checkImage(input.bytes);
  if (!checked.ok) return checked;
  const itemId = crypto.randomUUID();
  let storagePath: string;
  try {
    storagePath = await saveUpload(await studentId(), itemId, checked.extension, input.bytes);
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  const browserSize = input.width && input.height ? { width: input.width, height: input.height } : null;
  const result = await editAsStudent((t, owner, ctx) => {
    const item = edits.addItem(
      t,
      owner,
      {
        id: itemId,
        kind: "image",
        title: input.title,
        note: input.note,
        storage_path: storagePath,
        url: input.url,
        source: input.source,
        source_label: input.sourceLabel,
        palette: paletteFromHexes(input.palette ?? []),
        tags: input.tags,
        width: browserSize?.width ?? checked.width ?? undefined,
        height: browserSize?.height ?? checked.height ?? undefined,
        canvas: input.canvas ?? null,
      },
      ctx,
    );
    if (input.projectId) edits.linkItem(t, owner, item.id, input.projectId, input.stage ?? null, ctx);
    return savedItemOf(item);
  });
  // Nothing refers to the file when the item was not saved.
  if (!result.ok) await removeUpload(storagePath).catch(() => undefined);
  return result;
}

export type StoreNoteInput = Placement & { note: string; source?: ItemSource };

/** Saves a written note to the Swatchbook, and to a project's references when `projectId` is set. */
export async function storeNoteItem(input: StoreNoteInput): Promise<ActionResult<SavedItem>> {
  if (!input.note.trim()) return { ok: false, error: "Write the note first." };
  return editAsStudent((t, owner, ctx) => {
    const item = edits.addItem(
      t,
      owner,
      {
        kind: "note",
        note: input.note,
        // A note typed in the Studio: "upload" is the closest source.
        source: input.source ?? "upload",
        tags: input.tags,
        width: 1140,
        height: 720,
        canvas: input.canvas ?? null,
      },
      ctx,
    );
    if (input.projectId) edits.linkItem(t, owner, item.id, input.projectId, null, ctx);
    return savedItemOf(item);
  });
}

// Link previews fetch other sites; a few at a time is plenty for one machine, and keeps a
// burst of pasted links (or anyone who can reach the dev server, until M4 adds sign-in)
// from opening many connections at once. previewLink always answers within
// PREVIEW_TIMEOUT_MS + PREVIEW_DEADLINE_GRACE_MS (16 s), so a slot is never held for good.
const MAX_PREVIEWS = 4;
let previewsRunning = 0;
const previewQueue: (() => void)[] = [];

async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (previewsRunning >= MAX_PREVIEWS) await new Promise<void>((start) => previewQueue.push(start));
  previewsRunning++;
  try {
    return await work();
  } finally {
    previewsRunning--;
    previewQueue.shift()?.();
  }
}

export interface StoreLinkInput extends Placement {
  /** What was pasted or shared: an address, or text with one in it ("Look https://pin.it/x"). */
  url: string;
  /** A title to keep when the page gives none (a share's title). */
  title?: string | null;
}

/**
 * Saves a link to the Swatchbook with the picture behind it (src/lib/link-preview.ts): an
 * image item keeping the page's address and credit (the pinner, "@handle", the site) when the
 * picture came back, else a link item and a `notice` saying why, so the student can add the
 * picture (attachImage). Refused, with nothing saved, only for an address that is not a
 * link or that Notch must not open.
 */
export async function storeLinkItem(input: StoreLinkInput): Promise<ActionResult<SavedLink>> {
  let preview: LinkPreview;
  try {
    preview = await limited(() => previewLink(input.url));
  } catch (error) {
    if (error instanceof LinkError) return { ok: false, error: LINK_PROBLEM_TEXT[error.problem] };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  const itemId = crypto.randomUUID();
  let storagePath: string | null = null;
  if (preview.image) {
    try {
      storagePath = await saveUpload(await studentId(), itemId, preview.image.extension, preview.image.bytes);
    } catch (error) {
      console.error(error);
      return { ok: false, error: SAVE_FAILED };
    }
  }
  const result = await editAsStudent((t, owner, ctx) => {
    const item = edits.addItem(
      t,
      owner,
      {
        id: itemId,
        kind: storagePath ? "image" : "link",
        // The page's title, tidied; never its description of the picture (alt_text is the student's).
        title: preview.title ?? input.title,
        note: input.note,
        storage_path: storagePath,
        url: preview.pageUrl,
        source: preview.source,
        source_label: preview.sourceLabel,
        tags: input.tags,
        width: preview.image?.width ?? undefined,
        height: preview.image?.height ?? undefined,
        canvas: input.canvas ?? null,
      },
      ctx,
    );
    if (input.projectId) edits.linkItem(t, owner, item.id, input.projectId, input.stage ?? null, ctx);
    return {
      item: savedItemOf(item),
      notice: !storagePath && preview.problem ? LINK_PROBLEM_TEXT[preview.problem] : null,
    };
  });
  if (!result.ok && storagePath) await removeUpload(storagePath).catch(() => undefined);
  return result;
}

export interface AttachImageInput {
  bytes: Uint8Array;
  palette?: readonly string[];
  width?: number;
  height?: number;
}

/**
 * "Add the picture": turns the student's link item into a picture, keeping its address,
 * source, credit and title. Checked before the file is written, and checked again in the
 * write queue: when two adds race (two tabs, the share page and the Swatchbook), the first
 * wins and the other removes only its own file, because every attempt writes a file of its
 * own ({item id}-{attempt}.{ext}).
 */
export async function storeAttachedImage(itemId: string, input: AttachImageInput): Promise<ActionResult<SavedItem>> {
  const checked = checkImage(input.bytes);
  if (!checked.ok) return checked;
  let storagePath: string;
  try {
    const t = await readTables();
    const owner = studentOf(t, await currentStudentUsername());
    edits.attachableItem(t, owner, itemId);
    const attempt = crypto.randomUUID().slice(0, 8);
    storagePath = await saveUpload(owner.id, `${itemId}-${attempt}`, checked.extension, input.bytes);
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  const browserSize = input.width && input.height ? { width: input.width, height: input.height } : null;
  const result = await editAsStudent((t, owner) =>
    savedItemOf(
      edits.attachImage(t, owner, itemId, {
        storage_path: storagePath,
        width: browserSize?.width ?? checked.width ?? undefined,
        height: browserSize?.height ?? checked.height ?? undefined,
        palette: paletteFromHexes(input.palette ?? []),
      }),
    ),
  );
  if (!result.ok) await removeUpload(storagePath).catch(() => undefined);
  return result;
}
