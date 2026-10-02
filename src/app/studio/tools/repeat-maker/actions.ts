"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { fileHref, MAX_IMAGE_BYTES } from "@/lib/files";
import { sniffImage } from "@/lib/link-preview";
import { MAX_PALETTE, paletteFromHexes } from "@/lib/palette";
import { REPEAT_LAYOUTS } from "@/lib/repeat/layout";
import { IMAGE_TOO_LARGE, SAVE_FAILED } from "@/lib/saving";
import { readTables, removeUpload, saveUpload } from "@/lib/store/db";
import { addItem, EditError, linkItem } from "@/lib/store/edits";
import type { Tables } from "@/lib/store/tables";
import { createRepeat, updateRepeat, type RepeatInput, type RepeatPatch } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";
import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import type { PreflightCheck } from "@/lib/preflight/types";
import type { Repeat, RepeatLayout } from "@/lib/repeat/types";
import type { Item, Profile } from "@/lib/types";

// "Save repeat" in the Repeat Maker (docs/SCREENS.md §15: "Saves a repeats row and an item on
// the project"). One action, so the tile and the row are saved together or not at all: the
// tile PNG (made in the browser at the export DPI) is stored under a new item's id, then one
// change adds the item to the Swatchbook and the project's stage and creates or updates the
// repeat with it as output_item_id. If the change is refused, the file is removed again.
//
// A tile over the Studio's 15 MB picture limit is not sent: the repeat's settings and print
// check are saved without an output picture (the old tile no longer shows these settings, so
// it stops being the repeat's output), and the tool offers the download instead.
//
// Saving again never piles tiles up: the repeat's previous tile is removed (its row, its
// links and its file) when it is still the untouched tool output that only this repeat names
// (replaceableTile). A tile the student made their own, or that a colorway, a print export or
// anything else names, is kept.
//
// This is a public endpoint whatever the tool sends, so everything is checked here; the
// edits check ownership, the engine's limits and the print check's shape again.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that repeat was not valid." };

const Finite = z.number().finite();
const HEX = /^#[0-9a-f]{6}$/i;
const Hex = z.string().regex(HEX);

const Check = z
  .object({
    id: z.string().max(40),
    status: z.enum(["pass", "info", "warning", "error"]),
    title: z.string().max(200),
    message: z.string().max(1000),
    detail: z.record(z.string(), z.unknown()),
    fix: z.object({ id: z.string().max(40), label: z.string().max(120), value: Finite.optional() }).optional(),
  })
  .loose();

const Meta = z.object({
  repeatId: z.string().min(1).max(64).nullable(),
  projectId: z.string().min(1).max(64),
  stage: z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .nullable(),
  motifItemId: z.string().min(1).max(64),
  layout: z.enum(REPEAT_LAYOUTS.map((option) => option.id) as [string, ...string[]]),
  offsetXPct: Finite,
  offsetYPct: Finite,
  tileWidthCm: Finite,
  tileHeightCm: Finite,
  dpi: z.number().int(),
  settings: z.object({
    scale: Finite,
    rotation: Finite,
    spacing: Finite,
    background: Hex,
    fabric_width_cm: Finite.optional(),
  }),
  preflight: z.array(Check).max(40),
  /** The tile's title in the Swatchbook. */
  title: z.string().max(200),
});

export interface SavedRepeat {
  repeatId: string;
  /** The saved tile picture, when one was sent. */
  outputItemId: string | null;
  outputSrc: string | null;
}

function parseMeta(raw: FormDataEntryValue | null): z.infer<typeof Meta> | null {
  if (typeof raw !== "string" || raw.length > 64_000) return null;
  try {
    const parsed = Meta.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function formNumber(form: FormData, name: string): number | undefined {
  const raw = form.get(name);
  const value = typeof raw === "string" ? Number(raw) : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * The repeat's tile, when a save may remove it: still the tool's untouched output (an upload
 * with no note, description, tag of the student's own or place on the cutting table, in this
 * project only) and named by nothing in the store but this repeat. Item ids are unique, so a
 * row that mentions the id anywhere (a colorway, a print export, a sample's photos, a page's
 * hero, an AI log entry) keeps it.
 */
function replaceableTile(t: Tables, owner: Profile, repeat: Repeat): Item | null {
  const id = repeat.output_item_id;
  const item = id ? t.items.find((row) => row.id === id && row.owner_id === owner.id) : undefined;
  if (!id || !item || item.kind !== "image" || item.source !== "upload") return null;
  if (item.note || item.alt_text || item.canvas_x !== null) return null;
  const paletteNames = new Set(item.palette.map((color) => color.name));
  if (item.tags.some((tag) => !paletteNames.has(tag))) return null;
  if (t.project_items.some((link) => link.item_id === id && link.project_id !== repeat.project_id)) return null;
  for (const [name, rows] of Object.entries(t) as [keyof Tables, unknown[]][]) {
    if (name === "items" || name === "project_items" || !Array.isArray(rows)) continue;
    for (const row of rows) {
      const other = name === "repeats" && (row as Repeat).id === repeat.id ? { ...(row as Repeat), output_item_id: null } : row;
      if (JSON.stringify(other).includes(id)) return null;
    }
  }
  return item;
}

/** Removes a tile replaceableTile allowed: the item and its places in the project. Returns its file. */
function removeTile(t: Tables, item: Item): string | null {
  t.items.splice(t.items.indexOf(item), 1);
  for (let index = t.project_items.length - 1; index >= 0; index -= 1) {
    if (t.project_items[index].item_id === item.id) t.project_items.splice(index, 1);
  }
  return item.storage_path;
}

/**
 * Form fields: `meta` (JSON: the repeat and its print check, see Meta), and optionally `file`
 * (the tile, a PNG up to 15 MB), `width` and `height` (its pixel size) and `palette`
 * (repeated hexes read in the browser, appendImageFacts).
 */
export async function saveRepeat(form: FormData): Promise<ActionResult<SavedRepeat>> {
  const meta = parseMeta(form.get("meta"));
  if (!meta) return INVALID;
  const file = form.get("file");
  if (file !== null && !(file instanceof File)) return INVALID;
  const hexes = form
    .getAll("palette")
    .filter((value): value is string => typeof value === "string" && HEX.test(value))
    .slice(0, MAX_PALETTE * 2);

  let storagePath: string | null = null;
  let itemId: string | null = null;
  if (file && file.size > 0) {
    if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: IMAGE_TOO_LARGE };
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return INVALID;
    }
    // The tile must be the PNG it says it is: the file route serves it by its name.
    if (sniffImage(bytes)?.mime !== "image/png") return INVALID;
    itemId = crypto.randomUUID();
    try {
      const ownerId = studentOf(await readTables(), await currentStudentUsername()).id;
      storagePath = await saveUpload(ownerId, itemId, "png", bytes);
    } catch (error) {
      console.error(error);
      return { ok: false, error: SAVE_FAILED };
    }
  }

  const result = await editAsStudent((t, owner, ctx) => {
    let previous: Item | null = null;
    if (meta.repeatId) {
      // Saving never moves a repeat: its tile goes to the repeat's own project.
      const existing = t.repeats.find((row) => row.id === meta.repeatId && row.owner_id === owner.id);
      if (existing && existing.project_id !== meta.projectId)
        throw new EditError("That repeat belongs to another project. Open it from there.");
      // Every save replaces the repeat's output: with the new tile, or with none when the
      // tile was too large to send (the old one shows other settings).
      if (existing) previous = replaceableTile(t, owner, existing);
    }
    let outputItemId: string | null = null;
    if (itemId && storagePath) {
      const item = addItem(
        t,
        owner,
        {
          id: itemId,
          kind: "image",
          title: meta.title,
          storage_path: storagePath,
          source: "upload",
          palette: paletteFromHexes(hexes),
          width: formNumber(form, "width"),
          height: formNumber(form, "height"),
        },
        ctx,
      );
      linkItem(t, owner, item.id, meta.projectId, meta.stage, ctx);
      outputItemId = item.id;
    }
    const patch: RepeatPatch = {
      motif_item_id: meta.motifItemId,
      layout: meta.layout as RepeatLayout,
      offset_x_pct: meta.offsetXPct,
      offset_y_pct: meta.offsetYPct,
      tile_w_cm: meta.tileWidthCm,
      tile_h_cm: meta.tileHeightCm,
      dpi: meta.dpi,
      settings: meta.settings,
      preflight: meta.preflight as PreflightCheck[],
      output_item_id: outputItemId,
    };
    const repeat = meta.repeatId
      ? updateRepeat(t, owner, meta.repeatId, patch, ctx)
      : createRepeat(t, owner, { ...patch, project_id: meta.projectId } as RepeatInput, ctx);
    const removedFile = previous && previous.id !== outputItemId ? removeTile(t, previous) : null;
    return {
      saved: {
        repeatId: repeat.id,
        outputItemId: repeat.output_item_id,
        outputSrc: outputItemId ? fileHref(storagePath) : null,
      },
      removedFile,
    };
  });
  if (!result.ok) {
    if (storagePath) await removeUpload(storagePath).catch(() => undefined);
    return result;
  }
  // The replaced tile's file goes once the store no longer names it.
  if (result.value.removedFile) await removeUpload(result.value.removedFile).catch(() => undefined);
  return { ok: true, value: result.value.saved };
}
