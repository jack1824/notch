import { fitWithin, type ImageRequest } from "./layout";

// Pictures for the PDF, prepared in the browser. react-pdf embeds only JPEG and PNG, as they
// are, so each stored image is decoded by the browser (any type the Studio stores: JPEG, PNG,
// WebP, GIF, AVIF), turned upright by its EXIF orientation, scaled to what its largest box on
// the PDF needs at print resolution (imageRequests in ./layout.ts: a mosaic tile about
// 1000px, the cover's picture side at most 2400px) and saved as a JPEG. A phone photo goes in at
// a hundred kilobytes or so rather than several megabytes, so the PDF stays small enough to
// email. Transparent parts (a background-removed cutout) sit on the picture's own color, as
// on the public pages.

/** JPEG quality: no visible loss in print at this size. */
const QUALITY = 0.86;

/**
 * Decodes an image at about `edge` on its longest side. With its stored size the browser
 * scales while it decodes (resizeWidth), so a phone never holds a 12-megapixel bitmap for a
 * 1000px tile; a browser without those options decodes it whole, which still works.
 */
async function decode(blob: Blob, request: ImageRequest): Promise<ImageBitmap> {
  if (request.width > 0 && request.height > 0) {
    const target = fitWithin(request.width, request.height, request.edge);
    try {
      // Only the width: the browser keeps the picture's own proportions (EXIF rotation applied).
      return await createImageBitmap(blob, { resizeWidth: target.width, resizeQuality: "high" });
    } catch {
      // Options not supported: decode it whole below.
    }
  }
  return createImageBitmap(blob);
}

async function toJpeg(request: ImageRequest): Promise<Blob | null> {
  const response = await fetch(request.src);
  if (!response.ok) return null;
  const bitmap = await decode(await response.blob(), request);
  try {
    const size = fitWithin(bitmap.width, bitmap.height, request.edge);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = request.fill;
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  } finally {
    bitmap.close();
  }
}

export interface PreparedImages {
  /** JPEG by the picture's src. */
  images: Map<string, Blob>;
  /** How many could not be prepared (gone, or a type this browser cannot decode). */
  missing: number;
}

/**
 * Prepares each stored picture (unique by src, as imageRequests gives them), one at a time:
 * a phone holds one decoded photo in memory, not ten. A picture that fails is left out, and
 * the PDF draws its color tile instead.
 */
export async function prepareImages(requests: readonly ImageRequest[]): Promise<PreparedImages> {
  const images = new Map<string, Blob>();
  let missing = 0;
  for (const request of requests) {
    try {
      const jpeg = await toJpeg(request);
      if (jpeg) images.set(request.src, jpeg);
      else missing += 1;
    } catch {
      missing += 1;
    }
  }
  return { images, missing };
}
