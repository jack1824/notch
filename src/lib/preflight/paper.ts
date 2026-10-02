import { presetById, presetPage, type PresetId } from "../print/presets";
import {
  BLEED_MM,
  effectiveDpiMm,
  formatMm,
  formatPageSize,
  matchPaperSize,
  sameSheet,
  type PageSize,
} from "../print/sizes";
import type { PreflightCheck } from "./types";

// The paper print checks (docs/BRANCH_AI_PLAN.md §6.1, "Paper"), for every preset except the
// fabric sample (src/lib/print/presets.ts). Copy from docs/mockups/PrintStudio.dc.html:104-107
// where it has it. Following the plan over the mockup: a missing bleed is a warning, not an
// error (the mockup draws it red; docs/SCREENS.md "Checks follow the plan's rules"), and the
// colorway sheet runs these checks, not the fabric ones.
//
// Image resolution: the plan asks for every image at 300 DPI at its placed size and warns
// below 200. Between 200 and 299 the check is a note: it prints well at arm's length, so it
// should not count as a thing to fix.

/** Below this DPI at placed size an image warns (§6.1). */
export const PAPER_MIN_DPI = 200;
/** At and above this, every image passes (§6.1). */
export const PAPER_STANDARD_DPI = 300;

// ---------------------------------------------------------------------------------------
// Page size
// ---------------------------------------------------------------------------------------

export interface PageSizeInput {
  preset: PresetId;
  /** The page as made, bleed included, in mm (a PDF's media box). */
  page: PageSize;
  /** Bleed on each side, in mm. Default 0. */
  bleedMm?: Bleed;
}

/** Bleed in mm: the same on every side, or per side. */
export type Bleed = number | { top: number; right: number; bottom: number; left: number };

function bleedSides(bleed: Bleed | undefined): { top: number; right: number; bottom: number; left: number } {
  if (bleed === undefined) return { top: 0, right: 0, bottom: 0, left: 0 };
  if (typeof bleed === "number") return { top: bleed, right: bleed, bottom: bleed, left: bleed };
  return bleed;
}

/** Page size (§6.1): an error unless the trimmed page is the preset's sheet, in either orientation. */
export function checkPageSize({ preset, page, bleedMm }: PageSizeInput): PreflightCheck {
  const title = "Page size";
  const expected = presetPage(preset);
  const { label } = presetById(preset);
  if (!expected) {
    throw new Error(`The page size check is for paper presets; "${preset}" is printed on fabric.`);
  }
  const bleed = bleedSides(bleedMm);
  const trim = {
    widthMm: page.widthMm - bleed.left - bleed.right,
    heightMm: page.heightMm - bleed.top - bleed.bottom,
  };
  const match = matchPaperSize(trim);
  const detail = {
    trimWidthMm: round1(trim.widthMm),
    trimHeightMm: round1(trim.heightMm),
    expectedWidthMm: expected.widthMm,
    expectedHeightMm: expected.heightMm,
    matches: match?.name ?? null,
  };
  if (sameSheet(trim, expected) && match) {
    return { id: "page_size", status: "pass", title, message: `${match.name} ${match.orientation}, matches the preset.`, detail };
  }
  const hasBleed = Object.values(bleed).some((side) => side > 0);
  const named = match ? ` (${match.name})` : "";
  const sheetName = matchPaperSize(expected)?.name;
  const noun = inSentence(label);
  return {
    id: "page_size",
    status: "error",
    title,
    message: `The page ${hasBleed ? "trims to" : "is"} ${formatPageSize(trim)}${named}, but ${article(noun)} ${noun} is ${formatPageSize(expected)}. Export it again at ${sheetName ? `${sheetName} size` : "that size"}.`,
    detail,
  };
}

// ---------------------------------------------------------------------------------------
// Bleed
// ---------------------------------------------------------------------------------------

export interface BleedInput {
  /** True when any artwork runs to the trim edge. */
  contentTouchesEdge: boolean;
  bleedMm?: Bleed;
}

/** Bleed (§6.1): 3 mm on every side when the artwork touches the edge; a warning otherwise. */
export function checkBleed({ contentTouchesEdge, bleedMm }: BleedInput): PreflightCheck {
  const title = "Bleed";
  const sides = bleedSides(bleedMm);
  const least = Math.min(sides.top, sides.right, sides.bottom, sides.left);
  const detail = { contentTouchesEdge, bleedMm: least, neededMm: BLEED_MM };
  if (!contentTouchesEdge) {
    return { id: "bleed", status: "pass", title, message: "Nothing touches the edge, so the page needs no bleed.", detail };
  }
  if (least >= BLEED_MM - 0.05) {
    return { id: "bleed", status: "pass", title, message: `${formatMm(least)} mm bleed on every side.`, detail };
  }
  const fix = { id: "add_bleed" as const, label: `Add ${BLEED_MM} mm bleed for me`, value: BLEED_MM };
  const message =
    least <= 0
      ? "The artwork touches the edge but there is no bleed. The shop may trim a white line into it."
      : `The bleed is ${formatMm(least)} mm, and print shops need ${BLEED_MM} mm. The shop may trim a white line into the artwork.`;
  return { id: "bleed", status: "warning", title, message, detail, fix };
}

// ---------------------------------------------------------------------------------------
// Image resolution
// ---------------------------------------------------------------------------------------

export interface PlacedImage {
  /** How the student knows it, e.g. "Mood image 2". Used in the message when one image is low. */
  label?: string;
  widthPx: number;
  heightPx: number;
  /** The size it is placed at on the page, in mm. */
  placedWidthMm: number;
  placedHeightMm: number;
}

/** An image's effective DPI at its placed size: the lower axis, rounded. */
export function placedDpi(image: PlacedImage): number {
  return Math.round(
    Math.min(effectiveDpiMm(image.widthPx, image.placedWidthMm), effectiveDpiMm(image.heightPx, image.placedHeightMm)),
  );
}

/**
 * Image resolution (§6.1): pass when every image is 300 DPI or more at its placed size, a
 * warning when any is under 200, a note in between. Images placed at no size are skipped.
 */
export function checkImageResolution(images: readonly PlacedImage[]): PreflightCheck {
  const title = "Image resolution";
  const placed = images.filter((image) => image.placedWidthMm > 0 && image.placedHeightMm > 0);
  const rated = placed.map((image) => ({ label: image.label ?? null, dpi: placedDpi(image) }));
  const low = rated.filter((image) => image.dpi < PAPER_STANDARD_DPI).sort((a, b) => a.dpi - b.dpi);
  const detail = { images: placed.length, low };
  if (placed.length === 0) {
    return { id: "image_resolution", status: "pass", title, message: "No images on the page.", detail };
  }
  if (low.length === 0) {
    return {
      id: "image_resolution",
      status: "pass",
      title,
      message: placed.length === 1 ? "The image is 300 DPI or more at its size." : "Every image is 300 DPI or more at its size.",
      detail,
    };
  }

  const soft = low.filter((image) => image.dpi < PAPER_MIN_DPI);
  if (soft.length > 0) {
    const [worst] = soft;
    const message =
      soft.length === 1
        ? `${worst.label ?? "One image"} is ${worst.dpi} DPI at this size. It will look soft up close; use the original photo if you have it.`
        : `${soft.length} images are under ${PAPER_MIN_DPI} DPI at their size, the lowest ${worst.dpi} DPI. They will look soft up close; use the original photos if you have them.`;
    return { id: "image_resolution", status: "warning", title, message, detail };
  }

  const [lowest] = low;
  const message =
    low.length === 1
      ? `${lowest.label ?? "One image"} is ${lowest.dpi} DPI at this size. Fine at arm's length; use the original if you want it sharp up close.`
      : `${low.length} images are under ${PAPER_STANDARD_DPI} DPI at their size, the lowest ${lowest.dpi} DPI. Fine at arm's length; use the originals if you want them sharp up close.`;
  return { id: "image_resolution", status: "info", title, message, detail };
}

// ---------------------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------------------

export interface PdfFont {
  name: string;
  embedded: boolean;
}

/** Fonts (§6.1): an error when any font is not embedded in the PDF. */
export function checkFonts(fonts: readonly PdfFont[]): PreflightCheck {
  const title = "Fonts";
  const missing = [...new Set(fonts.filter((font) => !font.embedded).map((font) => font.name))];
  const detail = { fonts: fonts.length, notEmbedded: missing };
  if (fonts.length === 0) {
    return { id: "fonts", status: "pass", title, message: "No text, so there are no fonts to embed.", detail };
  }
  if (missing.length === 0) {
    return { id: "fonts", status: "pass", title, message: "Embedded in the PDF.", detail };
  }
  const message =
    missing.length === 1
      ? `${missing[0]} is not embedded. Export the PDF again with fonts embedded, or the shop may print it in another typeface.`
      : `${missing.length} fonts are not embedded: ${missing.join(", ")}. Export the PDF again with fonts embedded, or the shop may print them in another typeface.`;
  return { id: "fonts", status: "error", title, message, detail };
}

// ---------------------------------------------------------------------------------------
// All paper checks
// ---------------------------------------------------------------------------------------

export interface PaperPreflightInput {
  preset: PresetId;
  page: PageSize;
  bleedMm?: Bleed;
  contentTouchesEdge: boolean;
  images: readonly PlacedImage[];
  fonts: readonly PdfFont[];
}

/** The four paper checks, in the plan's order. */
export function paperPreflight(input: PaperPreflightInput): PreflightCheck[] {
  return [
    checkPageSize({ preset: input.preset, page: input.page, bleedMm: input.bleedMm }),
    checkBleed({ contentTouchesEdge: input.contentTouchesEdge, bleedMm: input.bleedMm }),
    checkImageResolution(input.images),
    checkFonts(input.fonts),
  ];
}

/** "an A3 jury board", "a tech pack", "an A4 portfolio". */
function article(noun: string): string {
  return /^(A[0-9]|[aeiou])/.test(noun) ? "an" : "a";
}

/** A preset label inside a sentence: "Tech pack" → "tech pack"; "A3 jury board" stays. */
function inSentence(label: string): string {
  return /^A[0-9]/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
