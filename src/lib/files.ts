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
