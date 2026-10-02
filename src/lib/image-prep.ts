import type { PaletteColor } from "./types";

// What the Studio reads from a picture in the browser before saving it (docs/BUILD_PLAN.md,
// M5): its pixel size, for the cutting table card, and its named palette (palette.ts). One
// helper for every upload (the capture sheet, Swatchbook drops, Workbench stages, the
// generator's files, the share page) and for filling in pictures saved without a palette.
// Browser only: import it from client components and call it from event handlers or
// effects. The quantizer loads on first use, so pages that never read a picture skip it.
//
// The server names the colors again from their hexes (paletteFromHexes) and never trusts a
// name the browser sends; appendImageFacts sends hexes only.

/** The longest side colors are read at: at most 16,384 pixels, a few ms to quantize on a phone. */
const SAMPLE_SIDE = 128;
/** Past this the palette is given up and the save goes ahead without one; the Swatchbook fills it in later. */
export const PALETTE_TIMEOUT_MS = 1500;
/** The most pictures one fill-in pass reads (and one saveItemPalettes call takes). */
export const PALETTE_BATCH = 8;

export interface ImageFacts {
  /** Pixel size as the browser shows the picture, EXIF rotation applied. */
  width: number;
  height: number;
  /** 1–5 named colors, most used first; [] when they could not be read (in time). */
  palette: PaletteColor[];
}

export type ImageSource = Blob | string | HTMLImageElement;

/**
 * Whether the browser may read this address's pixels: an object URL, a data URL, or a file
 * on this site (the store's /api/files). Another site's picture taints the canvas unless it
 * is served with CORS headers, so the fill-in pass leaves those alone.
 */
export function readableSource(src: string): boolean {
  if (/^(blob|data):/i.test(src)) return true;
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** Decodes a chosen file, a URL or an <img> already showing the picture. */
async function load(source: ImageSource): Promise<{ image: HTMLImageElement; release: () => void }> {
  if (source instanceof HTMLImageElement) {
    if (!source.complete || source.naturalWidth === 0) await source.decode();
    return { image: source, release: () => {} };
  }
  const objectUrl = typeof source === "string" ? null : URL.createObjectURL(source);
  const release = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
  const image = new Image();
  image.decoding = "async";
  // Another origin's picture (Supabase Storage from M4) must allow CORS, or its pixels stay unreadable.
  if (typeof source === "string" && !readableSource(source)) image.crossOrigin = "anonymous";
  image.src = objectUrl ?? (source as string);
  try {
    await image.decode();
  } catch (error) {
    release();
    throw error;
  }
  return { image, release };
}

/** The picture's pixels at most SAMPLE_SIDE px on the longest side; null without a 2D canvas. */
function sample(image: HTMLImageElement, width: number, height: number): ImageData | null {
  const scale = Math.min(1, SAMPLE_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  // Each sample averages the pixels it stands for.
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Throws a SecurityError for another origin's picture served without CORS.
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function paletteOf(image: HTMLImageElement, width: number, height: number): Promise<PaletteColor[]> {
  try {
    const pixels = sample(image, width, height);
    if (!pixels) return [];
    const [{ extractColors }, { namePalette }] = await Promise.all([import("./palette-extract"), import("./palette")]);
    return namePalette(await extractColors(pixels));
  } catch {
    return [];
  }
}

function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    void work.then((value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

/**
 * Reads what a save needs from a picture: its pixel size and its named palette (given up
 * after PALETTE_TIMEOUT_MS, then []). null when the browser cannot decode it; the save then
 * goes without them, as before M5. Start it when the file is chosen, so it runs while the
 * student picks where to save.
 */
export async function readImage(source: ImageSource): Promise<ImageFacts | null> {
  let loaded: Awaited<ReturnType<typeof load>>;
  try {
    loaded = await load(source);
  } catch {
    return null;
  }
  const { image, release } = loaded;
  try {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) return null;
    return { width, height, palette: await within(paletteOf(image, width, height), PALETTE_TIMEOUT_MS, []) };
  } finally {
    release();
  }
}

/**
 * Adds what readImage found to an upload's form (uploadImage, attachImage): `width` and
 * `height`, and one `palette` field per color hex, most used first. Nothing for null.
 */
export function appendImageFacts(form: FormData, facts: ImageFacts | null): void {
  if (!facts) return;
  form.set("width", String(facts.width));
  form.set("height", String(facts.height));
  form.delete("palette");
  for (const color of facts.palette) form.append("palette", color.hex);
}

/** One picture saved without a palette, as saveItemPalettes takes it. */
export interface PaletteEntry {
  itemId: string;
  hexes: string[];
  width: number;
  height: number;
}

/**
 * The most pictures one fill-in pass tries, counting the ones that give no colors, so a run
 * of pictures that never will cannot keep the rest from being read.
 */
export const PALETTE_ATTEMPTS = PALETTE_BATCH * 2;

const UNREADABLE_KEY = "notch.palette-unreadable";
/** Pictures that gave no colors this session; ids from sessionStorage, read on first use. */
let unreadable: Set<string> | null = null;

function unreadableIds(): Set<string> {
  if (unreadable) return unreadable;
  unreadable = new Set();
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(UNREADABLE_KEY) ?? "[]");
    if (Array.isArray(stored)) for (const id of stored) if (typeof id === "string") unreadable.add(id);
  } catch {
    // No storage (a private window, blocked site data, the server): this page load only.
  }
  return unreadable;
}

function rememberUnreadable(itemId: string): void {
  const ids = unreadableIds();
  ids.add(itemId);
  try {
    window.sessionStorage.setItem(UNREADABLE_KEY, JSON.stringify([...ids].slice(-500)));
  } catch {
    // Kept for this page load only.
  }
}

/**
 * The fill-in pass: reads the pictures in order, one at a time, until PALETTE_BATCH have
 * given colors or PALETTE_ATTEMPTS have been tried, and returns the ones that gave colors,
 * ready for one saveItemPalettes call. Skips addresses the browser may not read
 * (readableSource) and stops early when `signal` aborts (the page left, an upload started).
 *
 * A picture that gives no colors (a missing file, a format this browser cannot decode, a
 * blank page, a read past PALETTE_TIMEOUT_MS) is not tried again this session (sessionStorage),
 * so the next visit reads the pictures after it; a new session tries it once more.
 * `read` is a test seam.
 */
export async function readPalettes(
  pictures: readonly { itemId: string; src: string }[],
  signal?: AbortSignal,
  read: (src: string) => Promise<ImageFacts | null> = readImage,
): Promise<PaletteEntry[]> {
  const entries: PaletteEntry[] = [];
  const skip = unreadableIds();
  let attempts = 0;
  for (const { itemId, src } of pictures) {
    if (signal?.aborted || entries.length >= PALETTE_BATCH || attempts >= PALETTE_ATTEMPTS) break;
    if (skip.has(itemId) || !readableSource(src)) continue;
    attempts++;
    const facts = await read(src);
    if (facts && facts.palette.length > 0) {
      entries.push({ itemId, hexes: facts.palette.map((color) => color.hex), width: facts.width, height: facts.height });
    } else if (!signal?.aborted) {
      rememberUnreadable(itemId);
    }
  }
  return entries;
}
