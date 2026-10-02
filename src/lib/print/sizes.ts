import { CM_PER_INCH } from "../repeat/size";

// Paper sizes and print size math for Print Studio (docs/BRANCH_AI_PLAN.md §6.1 "Page size"
// and "Image resolution", §6.2 presets). ISO 216 A sizes in mm, portrait (width < height); a
// PDF page is matched within 1 mm, since PDF sizes are in points (A4 is 595.28 x 841.89 pt,
// 210.0 x 297.0 mm). The mockup's preset lines use these numbers ("297 x 420 mm",
// PrintStudio.dc.html:95).

export type PaperSizeName = "A0" | "A1" | "A2" | "A3" | "A4" | "A5";
export type Orientation = "portrait" | "landscape";

export const MM_PER_INCH = CM_PER_INCH * 10;

/** ISO 216 sizes, portrait, in mm. */
export const PAPER_SIZES: Record<PaperSizeName, { widthMm: number; heightMm: number }> = {
  A0: { widthMm: 841, heightMm: 1189 },
  A1: { widthMm: 594, heightMm: 841 },
  A2: { widthMm: 420, heightMm: 594 },
  A3: { widthMm: 297, heightMm: 420 },
  A4: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
};

/** How far a page may be from a size and still be that size, in mm. */
export const PAGE_TOLERANCE_MM = 1;

/** Bleed print shops ask for on each side when the artwork runs to the edge (§6.1). */
export const BLEED_MM = 3;

export interface PageSize {
  widthMm: number;
  heightMm: number;
}

/** A size in an orientation: pageSize("A3", "landscape") is 420 x 297 mm. */
export function pageSize(name: PaperSizeName, orientation: Orientation): PageSize {
  const { widthMm, heightMm } = PAPER_SIZES[name];
  return orientation === "portrait" ? { widthMm, heightMm } : { widthMm: heightMm, heightMm: widthMm };
}

/** The orientation of a page (a square page counts as portrait). */
export function orientationOf(page: PageSize): Orientation {
  return page.widthMm > page.heightMm ? "landscape" : "portrait";
}

/** Which A size a page is, in either orientation, or null. */
export function matchPaperSize(page: PageSize): { name: PaperSizeName; orientation: Orientation } | null {
  const short = Math.min(page.widthMm, page.heightMm);
  const long = Math.max(page.widthMm, page.heightMm);
  for (const [name, size] of Object.entries(PAPER_SIZES) as [PaperSizeName, PageSize][]) {
    if (Math.abs(size.widthMm - short) <= PAGE_TOLERANCE_MM && Math.abs(size.heightMm - long) <= PAGE_TOLERANCE_MM) {
      return { name, orientation: orientationOf(page) };
    }
  }
  return null;
}

/** True when two pages are the same size in either orientation, within PAGE_TOLERANCE_MM. */
export function sameSheet(a: PageSize, b: PageSize): boolean {
  const [aShort, aLong] = [Math.min(a.widthMm, a.heightMm), Math.max(a.widthMm, a.heightMm)];
  const [bShort, bLong] = [Math.min(b.widthMm, b.heightMm), Math.max(b.widthMm, b.heightMm)];
  return Math.abs(aShort - bShort) <= PAGE_TOLERANCE_MM && Math.abs(aLong - bLong) <= PAGE_TOLERANCE_MM;
}

/** The page with `bleedMm` added on every side: A3 with 3 mm bleed is 303 x 426 mm. */
export function withBleed(page: PageSize, bleedMm: number): PageSize {
  return { widthMm: page.widthMm + 2 * bleedMm, heightMm: page.heightMm + 2 * bleedMm };
}

/** Pixels for a length printed at `dpi`: mmToPx(297, 300) = 3508. */
export function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

/** The printed length of `px` pixels at `dpi`, in mm. */
export function pxToMm(px: number, dpi: number): number {
  return (px / dpi) * MM_PER_INCH;
}

/** Effective DPI of `px` pixels printed `mm` long. 0 when either is not positive. */
export function effectiveDpiMm(px: number, mm: number): number {
  if (!(px > 0) || !(mm > 0)) return 0;
  return px / (mm / MM_PER_INCH);
}

/** A page's size in pixels at `dpi` (an A3 landscape board at 300 DPI is 4961 x 3508 px). */
export function pagePixels(page: PageSize, dpi: number): { widthPx: number; heightPx: number } {
  return { widthPx: mmToPx(page.widthMm, dpi), heightPx: mmToPx(page.heightMm, dpi) };
}

/** "297 x 420 mm", whole mm unless a size has a fraction (then one decimal). */
export function formatPageSize(page: PageSize): string {
  return `${formatMm(page.widthMm)} x ${formatMm(page.heightMm)} mm`;
}

export function formatMm(mm: number): string {
  return String(Math.round(mm * 10) / 10);
}
