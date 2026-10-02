import { readFile } from "node:fs/promises";
import path from "node:path";
import { uploadPath } from "@/lib/store/db";
import { IMAGE_TYPES } from "@/lib/files";

// The local store's uploaded files (docs/BUILD_PLAN.md, L0): /api/files/{owner_id}/{item_id}.{ext}
// serves .data/uploads/{owner_id}/{item_id}.{ext}. Item ids are never reused, so a file never
// changes under its address and browsers may keep it. Until accounts arrive (M4) anyone who
// has the address can load it, as on the student's own machine; Supabase Storage replaces
// this with signed URLs for private items.

const TYPES = Object.fromEntries(Object.entries(IMAGE_TYPES).map(([type, extension]) => [extension, type]));

export async function GET(_request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await ctx.params;
  // Next has already decoded each segment; uploadPath refuses anything outside the uploads.
  const storagePath = parts.join("/");
  const type = TYPES[path.extname(storagePath).slice(1).toLowerCase()];
  if (!type) return new Response("Not found", { status: 404 });

  let bytes: Buffer;
  try {
    bytes = await readFile(uploadPath(storagePath));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
