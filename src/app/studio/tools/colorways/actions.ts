"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { versionedTitle } from "@/components/studio/toolkit/colorway/model";
import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import { toolStageOf } from "@/lib/data/toolkit-common";
import { fileHref, MAX_IMAGE_BYTES } from "@/lib/files";
import { sniffImage } from "@/lib/link-preview";
import { paletteFromHexes } from "@/lib/palette";
import { IMAGE_TOO_LARGE, SAVE_FAILED } from "@/lib/saving";
import { readTables, removeUpload, saveUpload } from "@/lib/store/db";
import * as edits from "@/lib/store/edits";
import { createColorway, deleteColorway as deleteColorwayRow, updateColorway } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";
import { workbenchHref } from "@/lib/studio-nav";

// Colorway Studio's saves (docs/SCREENS.md §16, Colorways.dc.html "Save to project"). A
// colorway is saved as two things at once: the recolored print as a picture on the project
// (in the stage that offers the studio, so the Workbench shows it), and a `colorways` row
// that records the print, its repeat and one target per source color (src/lib/colorway). One
// write does both, so neither is ever saved without the other; the file is removed again when
// the write is refused. Checked like every Studio action: this is a public endpoint, whatever
// the screen sends.
//
// "Save changes" adds a new picture too (the store has no edit that replaces a picture's
// file yet), titled with its version ("..., Laterite colorway, version 2"), so the pictures it
// follows, which stay in the Swatchbook, are told apart from it.

const INVALID: ActionResult<never> = {
  ok: false,
  error: "Something in that colorway was not valid.",
};

const Id = z.string().min(1).max(64);
const Color = z.object({
  name: z.string().trim().min(1).max(40),
  hex: z.string().regex(/^#[0-9a-f]{6}$/i),
});

const Meta = z.object({
  projectId: Id,
  /** The picture it recolors. */
  printItemId: Id,
  repeatId: Id.nullable(),
  /** A saved colorway to update; null saves a new one. */
  colorwayId: Id.nullable(),
  /** The new picture's title: "Ajrakh board, Laterite colorway". */
  title: z.string().trim().min(1).max(200),
  /** The colorway's own name ("Laterite"); left out keeps the one it has. */
  name: z.string().max(200).nullable().optional(),
  /** One target per source color, in the source colors' order. */
  palette: z.array(Color).min(1).max(16),
  /** The recolor's colors by area, most first: the picture's named palette. */
  pictureColors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(16),
});

export interface SavedColorway {
  colorwayId: string;
  itemId: string;
  /** The new picture's title (with its version when changes were saved). */
  itemTitle: string;
  /** The recolor's stored picture. */
  outputSrc: string | null;
  workbenchHref: string;
}

function parseMeta(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw.length > 8000) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * "Save to project". Form fields: `file` (the recolored print as a PNG, made in the browser)
 * and `meta` (JSON: projectId, printItemId, repeatId, colorwayId, title, palette, pictureColors).
 */
export async function saveColorway(form: FormData): Promise<ActionResult<SavedColorway>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "There is no colorway to save." };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: IMAGE_TOO_LARGE };
  const meta = Meta.safeParse(parseMeta(form.get("meta")));
  if (!meta.success) return INVALID;
  const input = meta.data;

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return INVALID;
  }
  // The file must be the picture it says it is: the file route serves it by its type.
  const sniffed = sniffImage(bytes);
  if (!sniffed) return { ok: false, error: "Save the colorway as a PNG." };

  const username = await currentStudentUsername();
  const itemId = crypto.randomUUID();
  let storagePath: string;
  try {
    storagePath = await saveUpload(studentOf(await readTables(), username).id, itemId, sniffed.extension, bytes);
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }

  const result = await editAsStudent((t, owner, ctx) => {
    const project = edits.ownProject(t, owner, input.projectId);
    const previous = input.colorwayId
      ? t.colorways.find((row) => row.id === input.colorwayId && row.owner_id === owner.id)
      : undefined;
    const before = previous?.output_item_id
      ? t.items.find((row) => row.id === previous.output_item_id && row.owner_id === owner.id)
      : undefined;
    const item = edits.addItem(
      t,
      owner,
      {
        id: itemId,
        kind: "image",
        title: input.colorwayId ? versionedTitle(input.title, before?.title ?? null) : input.title,
        storage_path: storagePath,
        source: "upload",
        palette: paletteFromHexes(input.pictureColors),
        width: sniffed.width ?? undefined,
        height: sniffed.height ?? undefined,
      },
      ctx,
    );
    // The stage that offers the studio ("Repeats, colorways and weaves"), else the project's references.
    edits.linkItem(t, owner, item.id, project.id, toolStageOf(t, project, "colorway_studio")?.key ?? null, ctx);
    const colorway = input.colorwayId
      ? updateColorway(t, owner, input.colorwayId, { palette: input.palette, output_item_id: item.id, name: input.name }, ctx)
      : createColorway(
          t,
          owner,
          {
            project_id: project.id,
            source_item_id: input.printItemId,
            repeat_id: input.repeatId,
            palette: input.palette,
            output_item_id: item.id,
            name: input.name ?? null,
          },
          ctx,
        );
    if (colorway.project_id !== project.id) throw new edits.EditError("That colorway belongs to another project.");
    return {
      colorwayId: colorway.id,
      itemId: item.id,
      itemTitle: item.title ?? input.title,
      outputSrc: fileHref(item.storage_path),
      workbenchHref: workbenchHref(project.id),
    };
  });
  // Nothing refers to the file when the colorway was not saved.
  if (!result.ok) await removeUpload(storagePath).catch(() => undefined);
  return result;
}

/** Deletes a saved colorway. Its picture stays in the Swatchbook and on the project. */
export async function deleteColorway(colorwayId: string): Promise<ActionResult> {
  const id = Id.safeParse(colorwayId);
  if (!id.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    deleteColorwayRow(t, owner, id.data, ctx);
    return null;
  });
}

/** Names a saved colorway ("Laterite"); empty clears the name. */
export async function renameColorway(colorwayId: string, name: string): Promise<ActionResult> {
  const parsed = z.object({ colorwayId: Id, name: z.string().max(200) }).safeParse({ colorwayId, name });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    updateColorway(t, owner, parsed.data.colorwayId, { name: parsed.data.name }, ctx);
    return null;
  });
}
