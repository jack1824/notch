// Where the browser loads a stored file (an item's storage_path, "{owner_id}/{item_id}.{ext}").
// The local store serves them from /api/files (src/app/api/files/[...path]/route.ts); from M4
// they come from Supabase Storage and only this function changes.

export function fileHref(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  return `/api/files/${storagePath.split("/").map(encodeURIComponent).join("/")}`;
}

/** Image types the Studio stores, with the extension each is saved under. */
export const IMAGE_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/** The largest image the Studio stores, in bytes. Server actions accept up to 16 MB (next.config.ts). */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

/**
 * Video types the Studio stores (a rendered motion ad, src/lib/motion/formats.ts), with the
 * extension each is saved under. From M4 these go to the `assets` bucket.
 */
export const VIDEO_TYPES: Readonly<Record<string, string>> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
};

/** The largest video the Studio stores, in bytes: one upload, under the 16 MB action limit. */
export const MAX_VIDEO_BYTES = 15 * 1024 * 1024;

/**
 * Print Studio's exports that are not pictures the Studio shows (src/lib/print/presets.ts):
 * PDF boards and sheets, and TIFF fabric samples, with the extension each is saved under.
 * /api/files serves them as downloads.
 */
export const EXPORT_FILE_TYPES: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/tiff": "tif",
};

/**
 * The largest export the Studio stores, in bytes: an uncompressed 300 DPI TIFF of a 28 cm
 * tile is about 33 MB. 50 MB is also Supabase Storage's per-file limit on its free plan, which
 * replaces this store in M4. Server actions stop at 16 MB (next.config.ts), so a larger export
 * is posted to a route handler.
 */
export const MAX_EXPORT_BYTES = 50 * 1024 * 1024;

/**
 * Where a published picture loads from on public pages: its copy in the local portfolio folder,
 * served by /api/portfolio only while the project is published and the picture is on its page
 * (src/app/api/portfolio/[...path]/route.ts). From M4 the Supabase `portfolio` bucket.
 */
export function portfolioHref(ownerId: string, projectId: string, storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  const file = storagePath.split("/").pop();
  if (!file) return null;
  return `/api/portfolio/${[ownerId, projectId, file].map(encodeURIComponent).join("/")}`;
}

/**
 * The largest file a tool may save as a picture in the Swatchbook (a repeat tile at print
 * size, a recolored print): 50 MB, Supabase Storage's per-file limit on its free plan. Over
 * 16 MB it cannot come through a server action (next.config.ts): it is posted to
 * /api/items/tool-output.
 */
export const MAX_TOOL_OUTPUT_BYTES = 50 * 1024 * 1024;
