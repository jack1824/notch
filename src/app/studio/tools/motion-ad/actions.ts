"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import { fileHref, MAX_VIDEO_BYTES, VIDEO_TYPES } from "@/lib/files";
import { baseVideoType } from "@/lib/motion/formats";
import { sniffVideo } from "@/lib/motion/video";
import { SAVE_FAILED } from "@/lib/saving";
import { addGeneratedAsset } from "@/lib/store/asset-edits";
import { readTables, removeUpload, saveUpload, writeTables } from "@/lib/store/db";
import { EditError, editContext } from "@/lib/store/edits";
import { workbenchHref } from "@/lib/studio-nav";

// Saves a rendered motion ad (docs/SCREENS.md §9, "done": download and "Saved to project").
// The video is made in the browser; this stores the file under the student's folder
// (saveUpload, the `assets` bucket from M4) and adds it to the project's generated_assets,
// where the Workbench's "Made from this project" lists it. Checked like every Studio action
// (src/app/studio/actions.ts): this is a public endpoint, whatever the tool sends.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that video was not valid." };

const Settings = z.object({
  camera: z.enum(["orbit", "push_in", "float", "drift"]),
  depth_strength: z.number().int().min(0).max(100),
  text: z.string().max(40),
  length_s: z.union([z.literal(6), z.literal(10), z.literal(15)]),
  format: z.enum(["reel", "story", "square"]),
  credit: z.boolean(),
});

const Meta = z.object({ projectId: z.string().min(1).max(64), settings: Settings });

export interface SavedMotionAd {
  id: string;
  /** Where the stored video loads from. */
  href: string;
  /** The project on the Workbench, where it is listed. */
  workbenchHref: string;
}

function parseSettings(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw.length > 2000) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Form fields: `file` (the WebM or MP4 the tool recorded), `projectId`, and `settings` (JSON:
 * camera, depth_strength, text, length_s, format, credit, as AssetSettings).
 */
export async function saveMotionAd(form: FormData): Promise<ActionResult<SavedMotionAd>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "There is no video to save." };
  if (file.size > MAX_VIDEO_BYTES) return { ok: false, error: "That video is over 15 MB. Render a shorter one." };
  const type = baseVideoType(file.type);
  const extension = type ? VIDEO_TYPES[type] : undefined;
  if (!type || !extension) return { ok: false, error: "Save a WebM or MP4 video." };
  const meta = Meta.safeParse({ projectId: form.get("projectId"), settings: parseSettings(form.get("settings")) });
  if (!meta.success) return INVALID;

  const bytes = new Uint8Array(await file.arrayBuffer());
  // The file must be the video it says it is: the file route serves it under that type.
  if (sniffVideo(bytes) !== type) return { ok: false, error: "Save a WebM or MP4 video." };

  const username = await currentStudentUsername();
  const assetId = crypto.randomUUID();
  let storagePath: string;
  try {
    // The owner's id names the folder.
    const ownerId = studentOf(await readTables(), username).id;
    storagePath = await saveUpload(ownerId, assetId, extension, bytes);
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }

  const ctx = editContext();
  try {
    const asset = await writeTables((t) =>
      addGeneratedAsset(
        t,
        studentOf(t, username),
        {
          id: assetId,
          projectId: meta.data.projectId,
          kind: "motion_ad",
          status: "ready",
          storagePath,
          settings: meta.data.settings,
        },
        ctx,
      ),
    );
    // The Workbench lists it under "Made from this project".
    revalidatePath("/", "layout");
    return {
      ok: true,
      value: {
        id: asset.id,
        href: fileHref(asset.storage_path) ?? "",
        workbenchHref: workbenchHref(asset.project_id),
      },
    };
  } catch (error) {
    // Nothing refers to the file when the row was not saved.
    await removeUpload(storagePath).catch(() => undefined);
    if (error instanceof EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
}
