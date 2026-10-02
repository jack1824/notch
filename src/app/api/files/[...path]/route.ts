import { open, readFile } from "node:fs/promises";
import path from "node:path";
import { uploadPath } from "@/lib/store/db";
import { EXPORT_FILE_TYPES, IMAGE_TYPES, VIDEO_TYPES } from "@/lib/files";
import { byteRange } from "@/lib/motion/video";

// The local store's uploaded files (docs/BUILD_PLAN.md, L0): /api/files/{owner_id}/{item_id}.{ext}
// serves .data/uploads/{owner_id}/{item_id}.{ext}. Item ids are never reused, so a file never
// changes under its address and browsers may keep it. Until accounts arrive (M4) anyone who
// has the address can load it, as on the student's own machine; Supabase Storage replaces
// this with signed URLs for private items.
//
// Videos (a rendered motion ad, named by its generated_assets id) are served too, and answer
// a byte range, which players ask for to start playing and to seek. Print Studio's PDF and
// TIFF exports (named by their print_exports id) are served as downloads, never shown in the
// page: the link's `download` attribute names the file.

const IMAGES = Object.fromEntries(Object.entries(IMAGE_TYPES).map(([type, extension]) => [extension, type]));
const VIDEOS = Object.fromEntries(Object.entries(VIDEO_TYPES).map(([type, extension]) => [extension, type]));
const DOWNLOADS = Object.fromEntries(Object.entries(EXPORT_FILE_TYPES).map(([type, extension]) => [extension, type]));

const HEADERS = {
  "Cache-Control": "private, max-age=31536000, immutable",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await ctx.params;
  // Next has already decoded each segment; uploadPath refuses anything outside the uploads.
  const storagePath = parts.join("/");
  const extension = path.extname(storagePath).slice(1).toLowerCase();
  const image = IMAGES[extension];
  const video = VIDEOS[extension];
  const download = DOWNLOADS[extension];
  if (!image && !video && !download) return new Response("Not found", { status: 404 });

  if (image || download) {
    let bytes: Buffer;
    try {
      bytes = await readFile(uploadPath(storagePath));
    } catch {
      return new Response("Not found", { status: 404 });
    }
    const type = image ?? download;
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": type, ...(download ? { "Content-Disposition": "attachment" } : {}), ...HEADERS },
    });
  }

  let file: Awaited<ReturnType<typeof open>>;
  try {
    file = await open(uploadPath(storagePath), "r");
  } catch {
    return new Response("Not found", { status: 404 });
  }
  try {
    const { size } = await file.stat();
    const range = byteRange(request.headers.get("range"), size);
    if (range === "unsatisfiable") {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, ...HEADERS } });
    }
    const start = range?.start ?? 0;
    const end = range?.end ?? size - 1;
    const length = Math.max(0, end - start + 1);
    const bytes = new Uint8Array(length);
    if (length > 0) await file.read(bytes, 0, length, start);
    return new Response(bytes, {
      status: range ? 206 : 200,
      headers: {
        "Content-Type": video,
        "Accept-Ranges": "bytes",
        "Content-Length": String(length),
        ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
        ...HEADERS,
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  } finally {
    await file.close();
  }
}
