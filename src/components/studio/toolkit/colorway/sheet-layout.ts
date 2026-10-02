import {
  checkBleed,
  checkColorMode,
  checkFileFormat,
  checkImageResolution,
  checkPageSize,
  type PlacedImage,
  type PreflightCheck,
} from "@/lib/preflight";
import { presetById, presetPage } from "@/lib/print/presets";
import type { PageSize } from "@/lib/print/sizes";

// The colorway sheet's layout (docs/SCREENS.md §16: "Export a colorway sheet (A3, color names
// and hex)"; the colorway_sheet preset in src/lib/print/presets.ts: A3 landscape, 300 DPI), in
// millimetres, so the same numbers draw the preview and the file and feed the paper checks.
// A title band, then the colorways in up to four columns and three rows, each with its picture,
// its name and its colors (a chip, the name and the hex). Everything sits inside a 15 mm margin:
// nothing touches the trim, so the sheet needs no bleed.

export const SHEET_PRESET = "colorway_sheet" as const;

/** A3 landscape, 420 x 297 mm. */
export const SHEET_PAGE: PageSize = presetPage(SHEET_PRESET)!;
/** The preset's resolution (300 DPI). */
export const SHEET_DPI = presetById(SHEET_PRESET).dpi;

export const SHEET_MARGIN_MM = 15;
/** The most colorways one sheet holds: four across, three down. */
export const SHEET_MAX_COLORWAYS = 12;
const COLUMNS = 4;
const HEADER_MM = 27;
const FOOTER_MM = 9;
const GAP_X_MM = 8;
const GAP_Y_MM = 10;
const NAME_MM = 6.5;
const LINE_MM = 4.4;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SheetColorSlot {
  /** The chip's top-left corner; the name and hex follow on its line. */
  x: number;
  y: number;
  /** The room the line has for the name and hex. */
  width: number;
}

export interface SheetCell {
  box: Box;
  image: Box;
  /** The name's baseline. */
  nameY: number;
  colors: SheetColorSlot[];
}

export interface SheetLayout {
  page: PageSize;
  margin: number;
  /** Baselines of the title and the line under it, and where the rule is drawn. */
  titleY: number;
  metaY: number;
  ruleY: number;
  /** The footer's baseline. */
  footerY: number;
  cells: SheetCell[];
  /** The chip's side and the type sizes, in mm. */
  chip: number;
  text: { title: number; meta: number; name: number; color: number };
}

/**
 * Where everything goes for `count` colorways (1 to 12) of `colors` colors each (1 to 16).
 * Colorway lists run in one column for up to five colors and two columns past that.
 */
export function sheetLayout(count: number, colors: number): SheetLayout {
  const page = SHEET_PAGE;
  const n = Math.max(1, Math.min(SHEET_MAX_COLORWAYS, Math.round(count)));
  const k = Math.max(1, Math.min(16, Math.round(colors)));
  const margin = SHEET_MARGIN_MM;
  const columns = Math.min(COLUMNS, n);
  const rows = Math.ceil(n / COLUMNS);
  const top = margin + HEADER_MM;
  const bottom = page.heightMm - margin - FOOTER_MM;
  const cellWidth = (page.widthMm - 2 * margin - (columns - 1) * GAP_X_MM) / columns;
  const cellHeight = (bottom - top - (rows - 1) * GAP_Y_MM) / rows;
  const listColumns = k > 5 ? 2 : 1;
  const listRows = Math.ceil(k / listColumns);
  const listHeight = listRows * LINE_MM;
  const imageHeight = Math.max(12, cellHeight - NAME_MM - 2 - listHeight);

  const cells: SheetCell[] = [];
  for (let i = 0; i < n; i += 1) {
    const x = margin + (i % COLUMNS) * (cellWidth + GAP_X_MM);
    const y = top + Math.floor(i / COLUMNS) * (cellHeight + GAP_Y_MM);
    const image = { x, y, width: cellWidth, height: imageHeight };
    const nameY = y + imageHeight + NAME_MM - 1.6;
    const listTop = y + imageHeight + NAME_MM + 1;
    const slotWidth = (cellWidth - (listColumns - 1) * 3) / listColumns;
    const slots: SheetColorSlot[] = [];
    for (let c = 0; c < k; c += 1) {
      const column = Math.floor(c / listRows);
      slots.push({
        x: x + column * (slotWidth + 3),
        y: listTop + (c % listRows) * LINE_MM,
        width: slotWidth,
      });
    }
    cells.push({
      box: { x, y, width: cellWidth, height: cellHeight },
      image,
      nameY,
      colors: slots,
    });
  }

  return {
    page,
    margin,
    titleY: margin + 10,
    metaY: margin + 17,
    ruleY: margin + 21,
    footerY: page.heightMm - margin,
    cells,
    chip: 3.2,
    text: { title: 11, meta: 3.4, name: 3.6, color: 2.7 },
  };
}

/** The part of a picture of `width` x `height` px a cover-fitted box shows, in px. */
export function coverCrop(width: number, height: number, box: Pick<Box, "width" | "height">): { width: number; height: number } {
  const scale = Math.max(box.width / width, box.height / height);
  return {
    width: Math.round(box.width / scale),
    height: Math.round(box.height / scale),
  };
}

/** A picture placed on the sheet: the recolor's size in px, cropped to its box. */
export interface SheetPicture {
  /** The colorway's name, for the resolution message ("Laterite is 222 DPI at this size"). */
  label: string;
  widthPx: number;
  heightPx: number;
}

/**
 * The paper checks a PNG colorway sheet runs (docs/BRANCH_AI_PLAN.md §6.1; src/lib/preflight):
 * the page size, the bleed (nothing touches the trim) and each picture's resolution at its
 * placed size. The font check is for PDFs: a PNG carries its text as pixels.
 */
export function sheetChecks(layout: SheetLayout, pictures: readonly SheetPicture[]): PreflightCheck[] {
  const images: PlacedImage[] = pictures.slice(0, layout.cells.length).map((picture, i) => {
    const box = layout.cells[i].image;
    const shown = coverCrop(picture.widthPx, picture.heightPx, box);
    return {
      label: picture.label,
      widthPx: shown.width,
      heightPx: shown.height,
      placedWidthMm: box.width,
      placedHeightMm: box.height,
    };
  });
  return [
    checkPageSize({ preset: SHEET_PRESET, page: layout.page, bleedMm: 0 }),
    checkBleed({ contentTouchesEdge: false, bleedMm: 0 }),
    checkImageResolution(images),
  ];
}

/** The checks for one colorway saved as a PNG: its format and color mode (src/lib/preflight). */
export function fileChecks(): PreflightCheck[] {
  return [checkFileFormat("image/png"), checkColorMode("rgb")];
}
