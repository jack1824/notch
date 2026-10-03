import "server-only";

import { revalidatePath } from "next/cache";
import type { ActionResult, SavedItem, SavedLink } from "@/app/studio/actions";
import { currentStudentUsername } from "../data/persona";
import { uploadLabel } from "../captions";
import { studentOf } from "../data/session";
import { fileHref, MAX_EXPORT_BYTES, MAX_IMAGE_BYTES, MAX_TOOL_OUTPUT_BYTES } from "../files";
import {
  cleanPageUrl,
  LinkError,
  PREVIEW_TIMEOUT_MS,
  previewLink,
  safeGet,
  sniffImage,
  systemResolve,
  type LinkPreview,
} from "../link-preview";
import { paletteFromHexes } from "../palette";
import type { PreflightCheck } from "../preflight/types";
import type { PresetId } from "../print/presets";
import type { PrintSourceKind } from "../print/types";
import { IMAGE_TOO_LARGE, IMAGE_TYPE_REFUSED, LINK_PROBLEM_TEXT, SAVE_FAILED } from "../saving";
import type { Item, ItemSource, Profile, StageKey } from "../types";
import { removeGeneratedAsset } from "./asset-edits";
import { readTables, removeUpload, saveUpload, writeTables } from "./db";
import * as edits from "./edits";
import { cleanResearchFields, researchItemInput, savedResearchItem, type ResearchItemFields } from "./edits-research";
import { deleteItem, deleteProject } from "./edits-delete";
import { recordPrintExport } from "./edits-toolkit";
import { removeItemFromPortfolios, removePortfolioFiles, syncPortfolioProjects } from "./portfolio-files";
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
  const ctx = edits.editContext();
  try {
    // Throws SignedOutError (an EditError) for a browser nobody is signed in on.
    const username = await currentStudentUsername();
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

/** Where an item came from, as a name: the platform, or the site of the page it was saved from. */
export function siteOf(item: Pick<Item, "source" | "url">): string | null {
  if (item.source === "pinterest") return "Pinterest";
  if (item.source === "instagram") return "Instagram";
  if ((item.source === "web" || item.source === "research") && item.url) {
    try {
      return new URL(item.url).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  }
  return null;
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
    credit: item.credit ?? item.source_label,
    site: siteOf(item),
  };
}

/** The page address an item keeps: no fragment or share tracking (cleanPageUrl); null when it is not an address. */
function pageUrlOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return cleanPageUrl(new URL(url));
  } catch {
    return null;
  }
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

/**
 * The picture's bytes checked: a JPEG, PNG, WebP, GIF or AVIF up to 15 MB (or `maxBytes`, 50 MB
 * for a tool's output), whatever it claimed to be.
 */
function checkImage(bytes: Uint8Array, maxBytes: number = MAX_IMAGE_BYTES): CheckedImage {
  if (bytes.byteLength === 0) return { ok: false, error: "Choose an image to save." };
  if (bytes.byteLength > maxBytes) return { ok: false, error: maxBytes > MAX_IMAGE_BYTES ? "That file is over 50 MB. Save it smaller." : IMAGE_TOO_LARGE };
  const sniffed = sniffImage(bytes);
  if (!sniffed) return { ok: false, error: IMAGE_TYPE_REFUSED };
  return { ok: true, extension: sniffed.extension, width: sniffed.width, height: sniffed.height };
}

export interface StoreImageInput extends Placement {
  bytes: Uint8Array;
  source: ItemSource;
  sourceLabel?: string | null;
  /** The page it came from (a shared link), kept as its credit's address: tracking and fragment are removed here. */
  url?: string | null;
  title?: string | null;
  /** An upload's original file name: kept as its label when it names the picture (uploadLabel), never "Upload". */
  fileName?: string | null;
  /** A tool's output (a repeat tile at print size): allowed up to MAX_TOOL_OUTPUT_BYTES instead of 15 MB. */
  toolOutput?: boolean;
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
  const checked = checkImage(input.bytes, input.toolOutput ? MAX_TOOL_OUTPUT_BYTES : MAX_IMAGE_BYTES);
  if (!checked.ok) return checked;
  const itemId = crypto.randomUUID();
  let storagePath: string;
  try {
    storagePath = await saveUpload(await studentId(), itemId, checked.extension, input.bytes);
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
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
        url: pageUrlOf(input.url),
        source: input.source,
        source_label: input.sourceLabel ?? (input.source === "upload" ? uploadLabel(input.fileName) : null),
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

// ---------------------------------------------------------------------------------------
// Research saves
// ---------------------------------------------------------------------------------------

/** How a resource's picture is saved (the research judge report §1.4, "Rule by source"). */
export type ResearchSaveVia = "api_image" | "page_preview" | "link_only";

export interface StoreResearchInput {
  /** Built on the server from the student's own research run, never from what the browser sent. */
  fields: ResearchItemFields;
  saveVia: ResearchSaveVia;
  /** api_image: the picture's address from the API record. */
  imageUrl?: string | null;
  /** api_image: the hosts that picture may come from (the adapter's allowlist); any other is not fetched. */
  imageHosts?: readonly string[];
  /** The project it goes to as well: its references strip, or `stage` of it. */
  projectId?: string;
  stage?: StageKey | null;
}

export interface SavedResearchItem extends SavedLink {
  /** The resource was in the Swatchbook already (by its source_ref): nothing new was saved. */
  alreadySaved: boolean;
}

/** The picture of an API record, checked by its bytes, or null when it cannot be had. */
async function fetchRecordImage(imageUrl: string, hosts: readonly string[]): Promise<{ bytes: Uint8Array; extension: string; width: number | null; height: number | null } | null> {
  let url: URL;
  try {
    url = new URL(imageUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !hosts.includes(url.hostname.toLowerCase())) return null;
  try {
    const response = await safeGet(url, {
      accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
      maxBytes: MAX_IMAGE_BYTES,
      signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS),
      resolve: systemResolve,
    });
    if (response.status !== 200) return null;
    const checked = checkImage(response.body);
    return checked.ok ? { bytes: response.body, extension: checked.extension, width: checked.width, height: checked.height } : null;
  } catch {
    return null;
  }
}

/**
 * Saves a research resource to the Swatchbook (and to a project's stage when asked), one tap:
 * its API picture when it may be kept (api_image), else the page's picture as pasting the link
 * would (page_preview), else a link with a notice. The item keeps the resource's page, title,
 * publisher, credit, licence and reference; the student's note, description and tags are left
 * empty for them. A resource saved before answers with that item (alreadySaved), added to the
 * project when asked.
 */
export async function storeResearchItem(input: StoreResearchInput): Promise<ActionResult<SavedResearchItem>> {
  let fields: ResearchItemFields;
  try {
    fields = cleanResearchFields(input.fields);
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    throw error;
  }

  const link = (item: Item, notice: string | null, alreadySaved: boolean): SavedResearchItem => ({
    item: savedItemOf(item),
    notice,
    alreadySaved,
  });

  const tables = await readTables();
  const known = savedResearchItem(tables, studentOf(tables, await currentStudentUsername()), fields.source_ref);
  if (known) {
    return editAsStudent((t, owner, ctx) => {
      const item = savedResearchItem(t, owner, fields.source_ref) ?? known;
      if (input.projectId) edits.linkItem(t, owner, item.id, input.projectId, input.stage ?? null, ctx);
      return link(item, null, true);
    });
  }

  const itemId = crypto.randomUUID();
  let picture: { extension: string; bytes: Uint8Array; width: number | null; height: number | null } | null = null;
  let notice: string | null = null;
  if (input.saveVia === "api_image" && input.imageUrl) {
    picture = await fetchRecordImage(input.imageUrl, (input.imageHosts ?? []).map((host) => host.toLowerCase()));
  }
  if (!picture && input.saveVia !== "link_only") {
    try {
      const preview = await limited(() => previewLink(fields.url));
      if (preview.image) picture = preview.image;
      else if (preview.problem) notice = LINK_PROBLEM_TEXT[preview.problem];
    } catch (error) {
      notice = error instanceof LinkError ? LINK_PROBLEM_TEXT[error.problem] : null;
      if (!(error instanceof LinkError)) console.error(error);
    }
  }

  let storagePath: string | null = null;
  if (picture) {
    try {
      storagePath = await saveUpload(await studentId(), itemId, picture.extension, picture.bytes);
    } catch (error) {
      console.error(error);
      storagePath = null;
    }
  }

  let raced = false;
  const result = await editAsStudent((t, owner, ctx) => {
    // Saved meanwhile (two taps, two tabs): keep the first.
    const first = savedResearchItem(t, owner, fields.source_ref);
    if (first) {
      raced = true;
      if (input.projectId) edits.linkItem(t, owner, first.id, input.projectId, input.stage ?? null, ctx);
      return link(first, null, true);
    }
    const item = edits.addItem(
      t,
      owner,
      researchItemInput(
        fields,
        storagePath
          ? { id: itemId, storage_path: storagePath, width: picture?.width ?? undefined, height: picture?.height ?? undefined }
          : { id: itemId },
      ),
      ctx,
    );
    if (input.projectId) edits.linkItem(t, owner, item.id, input.projectId, input.stage ?? null, ctx);
    return link(item, storagePath ? null : notice, false);
  });
  if (storagePath && (!result.ok || raced)) await removeUpload(storagePath).catch(() => undefined);
  return result;
}

// ---------------------------------------------------------------------------------------
// Print exports
// ---------------------------------------------------------------------------------------

/** The kinds of file an export may be, by its bytes: the images the Studio stores, PDF and TIFF. */
function exportFileType(bytes: Uint8Array): string | null {
  const sniffed = sniffImage(bytes);
  if (sniffed) return sniffed.extension;
  const head = String.fromCharCode(...bytes.slice(0, 5));
  if (head === "%PDF-") return "pdf";
  if ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0) || (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 0x2a)) {
    return "tif";
  }
  return null;
}

export interface StorePrintExportInput {
  /**
   * The exported file: PNG, JPEG, WebP, PDF or TIFF, up to MAX_EXPORT_BYTES (50 MB). Over
   * 16 MB it cannot come through a server action (next.config.ts): post it to a route handler.
   */
  bytes: Uint8Array;
  projectId: string | null;
  preset: PresetId;
  /** What it was made from: a picture (the default), or the project's PDF or tech pack PDF. */
  sourceKind?: PrintSourceKind;
  /** The picture it was made from; null for a project's PDFs. */
  sourceItemId: string | null;
  /** The print check when it was exported; an error refuses the export. */
  preflight: PreflightCheck[];
}

/**
 * Saves an exported file and its print_exports row (recordPrintExport). The file is named by
 * the export's id in the student's folder and removed again if the row is refused.
 */
export async function storePrintExport(input: StorePrintExportInput): Promise<ActionResult<{ id: string; storagePath: string }>> {
  if (input.bytes.byteLength === 0) return { ok: false, error: "Export the file again." };
  if (input.bytes.byteLength > MAX_EXPORT_BYTES) return { ok: false, error: "That export is over 50 MB. Export it as a PNG, or at a lower DPI." };
  const extension = exportFileType(input.bytes);
  if (!extension) return { ok: false, error: "Export it as PNG, JPEG, PDF or TIFF." };
  const id = crypto.randomUUID();
  let storagePath: string;
  try {
    storagePath = await saveUpload(await studentId(), id, extension, input.bytes);
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  const result = await editAsStudent((t, owner, ctx) => {
    const row = recordPrintExport(
      t,
      owner,
      {
        id,
        project_id: input.projectId,
        preset: input.preset,
        source_kind: input.sourceKind ?? "item",
        source_item_id: input.sourceItemId,
        preflight: input.preflight,
        storage_path: storagePath,
      },
      ctx,
    );
    return { id: row.id, storagePath: row.storage_path };
  });
  if (!result.ok) await removeUpload(storagePath).catch(() => undefined);
  return result;
}

// ---------------------------------------------------------------------------------------
// What the tools made
// ---------------------------------------------------------------------------------------

/** Removes a generated asset of the student's own project (removeGeneratedAsset), and then its file. */
export async function deleteGeneratedAsset(assetId: string): Promise<ActionResult> {
  const result = await editAsStudent((t, owner, ctx) => removeGeneratedAsset(t, owner, assetId, ctx).storage_path);
  if (!result.ok) return result;
  if (result.value) await removeUpload(result.value).catch(() => undefined);
  return { ok: true, value: null };
}

// ---------------------------------------------------------------------------------------
// Publishing and deleting, with their files
// ---------------------------------------------------------------------------------------

/** Publishes or updates the project page, then brings its portfolio folder in step (copies, removals). */
export async function publishWithFiles(projectId: string): Promise<ActionResult<{ publicHref: string }>> {
  const result = await editAsStudent((t, owner, ctx) => {
    const project = edits.publishProject(t, owner, projectId, ctx);
    return { publicHref: `/${owner.username}/${project.slug}`, id: project.id };
  });
  if (!result.ok) return result;
  await syncPortfolioProjects([result.value.id]);
  return { ok: true, value: { publicHref: result.value.publicHref } };
}

/** Unpublishes the project page and removes its portfolio folder. */
export async function unpublishWithFiles(projectId: string): Promise<ActionResult> {
  const result = await editAsStudent((t, owner, ctx) => {
    const project = edits.unpublishProject(t, owner, projectId, ctx);
    return { ownerId: owner.id, id: project.id };
  });
  if (!result.ok) return result;
  await removePortfolioFiles(result.value.ownerId, result.value.id);
  return { ok: true, value: null };
}

/** Deletes a project (deleteProject), then its generated assets' files and its portfolio folder. */
export async function deleteProjectWithFiles(projectId: string): Promise<ActionResult<{ title: string }>> {
  const result = await editAsStudent((t, owner) => ({ ...deleteProject(t, owner, projectId), ownerId: owner.id }));
  if (!result.ok) return result;
  for (const file of result.value.assetFiles) await removeUpload(file).catch(() => undefined);
  await removePortfolioFiles(result.value.ownerId, projectId);
  return { ok: true, value: { title: result.value.title } };
}

/** Deletes an item (deleteItem), then its files and its copies in the portfolio folders; published pages re-sync. */
export async function deleteItemWithFiles(itemId: string): Promise<ActionResult> {
  const result = await editAsStudent((t, owner, ctx) => ({ ...deleteItem(t, owner, itemId, ctx), ownerId: owner.id }));
  if (!result.ok) return result;
  const { files, projectIds, publishedProjectIds, ownerId } = result.value;
  for (const file of files) await removeUpload(file).catch(() => undefined);
  await removeItemFromPortfolios(ownerId, projectIds, files);
  // The cover may have moved: the new one is copied now rather than on its first request.
  await syncPortfolioProjects(publishedProjectIds);
  return { ok: true, value: null };
}

// ---------------------------------------------------------------------------------------
// Replacing a picture's file, and cut-outs
// ---------------------------------------------------------------------------------------

export interface ReplaceImageInput {
  bytes: Uint8Array;
  palette?: readonly string[];
  width?: number;
  height?: number;
  /** A tool's output: up to MAX_TOOL_OUTPUT_BYTES. */
  toolOutput?: boolean;
}

/**
 * A picture's new file in place of the old (replaceItemImage): a colorway saved again, a tile
 * re-exported. The item keeps its id and links; the old file and cut-out are removed after the
 * write. Each attempt writes a file of its own ({item id}-{attempt}.{ext}).
 */
export async function storeReplacedImage(itemId: string, input: ReplaceImageInput): Promise<ActionResult<SavedItem>> {
  const checked = checkImage(input.bytes, input.toolOutput ? MAX_TOOL_OUTPUT_BYTES : MAX_IMAGE_BYTES);
  if (!checked.ok) return checked;
  let storagePath: string;
  try {
    const t = await readTables();
    const owner = studentOf(t, await currentStudentUsername());
    const item = edits.ownItem(t, owner, itemId);
    if (item.kind !== "image") return { ok: false, error: "Only a picture's file can be replaced." };
    storagePath = await saveUpload(owner.id, `${itemId}-${crypto.randomUUID().slice(0, 8)}`, checked.extension, input.bytes);
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  const result = await editAsStudent((t, owner) => {
    const { item, removed } = edits.replaceItemImage(t, owner, itemId, {
      storage_path: storagePath,
      width: input.width ?? checked.width ?? undefined,
      height: input.height ?? checked.height ?? undefined,
      palette: paletteFromHexes(input.palette ?? []),
    });
    const projectIds = [...new Set(t.project_items.filter((link) => link.item_id === itemId).map((link) => link.project_id))];
    return { saved: savedItemOf(item), removed, projectIds, ownerId: owner.id };
  });
  if (!result.ok) {
    await removeUpload(storagePath).catch(() => undefined);
    return result;
  }
  for (const file of result.value.removed) await removeUpload(file).catch(() => undefined);
  await removeItemFromPortfolios(result.value.ownerId, result.value.projectIds, result.value.removed);
  await syncPortfolioProjects(result.value.projectIds);
  return { ok: true, value: result.value.saved };
}

/** The image types a cut-out may be: transparent PNG or WebP. */
const CUTOUT_TYPES = new Set(["png", "webp"]);

/**
 * "Remove background" in the portfolio generator: saves the transparent copy made in the
 * browser as the picture's cut-out (setItemCutout), replacing an earlier one. Public pages,
 * the preview and the PDF show it from now on.
 */
export async function storeCutout(itemId: string, bytes: Uint8Array): Promise<ActionResult<{ cutoutSrc: string }>> {
  const checked = checkImage(bytes);
  if (!checked.ok) return checked;
  if (!CUTOUT_TYPES.has(checked.extension)) return { ok: false, error: "Save the cut-out as a PNG or WebP." };
  let storagePath: string;
  try {
    const t = await readTables();
    const owner = studentOf(t, await currentStudentUsername());
    const item = edits.ownItem(t, owner, itemId);
    if (item.kind !== "image" || !item.storage_path) return { ok: false, error: "Only a stored picture can have its background removed." };
    storagePath = await saveUpload(owner.id, `${itemId}-cutout-${crypto.randomUUID().slice(0, 8)}`, checked.extension, bytes);
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  const result = await editAsStudent((t, owner) => {
    const previous = edits.setItemCutout(t, owner, itemId, storagePath);
    const projectIds = [...new Set(t.project_items.filter((link) => link.item_id === itemId).map((link) => link.project_id))];
    return { previous, projectIds, ownerId: owner.id };
  });
  if (!result.ok) {
    await removeUpload(storagePath).catch(() => undefined);
    return result;
  }
  if (result.value.previous) {
    await removeUpload(result.value.previous).catch(() => undefined);
    await removeItemFromPortfolios(result.value.ownerId, result.value.projectIds, [result.value.previous]);
  }
  await syncPortfolioProjects(result.value.projectIds);
  return { ok: true, value: { cutoutSrc: fileHref(storagePath) ?? "" } };
}

/** "Restore background": the cut-out goes (clearItemCutout) and its file with it. */
export async function removeCutout(itemId: string): Promise<ActionResult> {
  const result = await editAsStudent((t, owner) => {
    const previous = edits.clearItemCutout(t, owner, itemId);
    const projectIds = [...new Set(t.project_items.filter((link) => link.item_id === itemId).map((link) => link.project_id))];
    return { previous, projectIds, ownerId: owner.id };
  });
  if (!result.ok) return result;
  if (result.value.previous) {
    await removeUpload(result.value.previous).catch(() => undefined);
    await removeItemFromPortfolios(result.value.ownerId, result.value.projectIds, [result.value.previous]);
  }
  await syncPortfolioProjects(result.value.projectIds);
  return { ok: true, value: null };
}
