"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { MAX_IMAGE_BYTES } from "@/lib/files";
import { IMAGE_TOO_LARGE } from "@/lib/saving";
import { removeCutout, storeCutout } from "@/lib/store/student";

// The portfolio generator's background removal (round 3, M7): the browser removes a photo's
// background (src/lib/cutout, a worker) and saves the transparent copy as the picture's
// cut-out; "Restore backgrounds" takes it away. The portfolio's surfaces (the generator
// preview, the project PDF, the public pages) show the cut-out; the Swatchbook and the
// Workbench keep the original.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);

/** Saves the cut-out of one picture. Form field: `file` (a PNG or WebP with transparency). */
export async function saveCutout(itemId: string, form: FormData): Promise<ActionResult<{ cutoutSrc: string }>> {
  const id = Id.safeParse(itemId);
  if (!id.success) return INVALID;
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return INVALID;
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: IMAGE_TOO_LARGE };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return INVALID;
  }
  return storeCutout(id.data, bytes);
}

/** "Restore background": the photo shows again on the portfolio. */
export async function restoreBackground(itemId: string): Promise<ActionResult> {
  const id = Id.safeParse(itemId);
  if (!id.success) return INVALID;
  return removeCutout(id.data);
}
