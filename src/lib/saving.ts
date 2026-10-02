import type { ActionResult } from "@/app/studio/actions";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "./files";

// What every Studio save shares (L0): the sentence for a change that did not save, the image
// checks the browser makes before an upload, and settle() for a request that never arrived.
// The server actions (src/app/studio/actions.ts) use the same words, so one failure always
// reads the same way wherever it shows.

export const SAVE_FAILED = "That did not save. Try again.";
export const IMAGE_TYPE_REFUSED = "Save a JPEG, PNG, WebP, GIF or AVIF image.";
export const IMAGE_TOO_LARGE = "That image is over 15 MB. Save a smaller one.";

/** The longest text each field keeps: the actions refuse more, so the fields stop there. */
export const MAX_TEXT = { brief: 20000, note: 2000, link: 2000 } as const;

/** Why uploadImage would refuse this file, checked before sending it; null when it would take it. */
export function imageProblem(file: Pick<File, "type" | "size">): string | null {
  if (!IMAGE_TYPES[file.type]) return IMAGE_TYPE_REFUSED;
  if (file.size > MAX_IMAGE_BYTES) return IMAGE_TOO_LARGE;
  return null;
}

/**
 * A server action's answer, with a request that never arrived (no connection, the server
 * gone, a body over its limit) turned into a failed result, so every caller has one path to
 * a toast.
 */
export async function settle<T>(action: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await action;
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}
