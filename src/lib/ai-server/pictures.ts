import "server-only";

import { readFile } from "node:fs/promises";
import { readAiConfig, visionAvailable, type Env } from "../ai/config";
import type { CapabilityId, ContextPicture, StudentContext } from "../ai/types";
import { uploadPath } from "../store/db";
import type { Tables } from "../store/tables";
import type { Profile, UUID } from "../types";
import { stripPicture } from "./strip";

// The student's own pictures for a vision request (docs/BRANCH_AI_PLAN.md §7.2: range_critic
// reads "range plan JSON + sketch images", technical_checker a tech pack with its flats):
// read from her stored files by item id, never sent by the browser, each without its metadata
// (strip.ts) and within a size budget. Gemini reads them at low resolution, so a picture
// costs the same few hundred tokens whatever its pixel size; the byte limits only keep the
// request small. A picture that is not hers, has no file, is not a JPEG, PNG or WebP, or is
// over the limit is left out, and the capability reads it by its title instead.

/** One picture's most bytes after stripping. */
export const MAX_PICTURE_BYTES = 4 * 1024 * 1024;
/** All of a request's pictures together. */
export const MAX_PICTURES_BYTES = 12 * 1024 * 1024;

export interface PictureOptions {
  /** At most this many, in the order asked. */
  max: number;
}

/** The pictures of these items that can be sent, in the order given, each once. */
export async function picturesFor(t: Tables, owner: Profile, itemIds: readonly UUID[], { max }: PictureOptions): Promise<ContextPicture[]> {
  const pictures: ContextPicture[] = [];
  let total = 0;
  for (const id of [...new Set(itemIds)]) {
    if (pictures.length >= max) break;
    const item = t.items.find((candidate) => candidate.id === id && candidate.owner_id === owner.id);
    if (!item || item.kind !== "image" || !item.storage_path) continue;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await readFile(uploadPath(item.storage_path)));
    } catch {
      continue;
    }
    const stripped = stripPicture(bytes);
    if (!stripped || stripped.bytes.length > MAX_PICTURE_BYTES || total + stripped.bytes.length > MAX_PICTURES_BYTES) continue;
    total += stripped.bytes.length;
    pictures.push({ itemId: item.id, mime: stripped.mime, base64: Buffer.from(stripped.bytes).toString("base64") });
  }
  return pictures;
}

/**
 * The context with the pictures a vision capability may read, when a vision model is
 * configured for it (AI_MODEL_VISION_STRONG, else AI_MODEL_VISION); else the context as it is,
 * and the capability runs in text mode on the text model.
 */
export async function withStudentPictures(
  ctx: StudentContext,
  args: { t: Tables; owner: Profile; env: Env; capability: CapabilityId; itemIds: readonly UUID[]; max: number },
): Promise<StudentContext> {
  if (args.itemIds.length === 0 || !visionAvailable(readAiConfig(args.env), args.capability)) return ctx;
  const pictures = await picturesFor(args.t, args.owner, args.itemIds, { max: args.max });
  return pictures.length > 0 ? { ...ctx, pictures } : ctx;
}
