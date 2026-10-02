import type { PaperPreflightInput, PdfFont, PlacedImage } from "@/lib/preflight";
import { presetById, presetPage, type Orientation, type PageSize, type PresetId } from "@/lib/print";

// Where things go on a paper print (docs/BRANCH_AI_PLAN.md §6.2 presets, §6.1 paper checks):
// the student's picture placed on the preset's sheet in one of three layouts, in millimetres
// from the top-left of the page as made (bleed included). One layout feeds the preview on
// screen, the PDF and the paper checks, so the checks describe the file exactly:
//
//   board    the mockup's jury board (PrintStudio.dc.html:56-64): the picture on one half,
//            the project's title and its palette on the other, inside a margin. Nothing
//            touches the edge.
//   full     the picture fills the page, cropped to it: it touches every edge, so the page
//            needs bleed (the "Add 3 mm bleed for me" fix extends the picture past the trim).
//   margins  the whole picture inside a margin, with an optional caption line under it.
//   swatches the colorway sheet (docs/SCREENS.md §16: "A3, color names and hex"): the board's
//            picture and title, then each color as a chip with its name and hex beside it.
//
// The board's proportions are the mockup's 600 x 424 preview of an A3 board: a 24 px margin
// and a 16 px gap (4% and 2.7% of the width, set here from the sheet's short side so a
// portrait or A2 board keeps them), the title at 30 px and the label at 11 px. A portrait
// board stacks the picture over the text.

export type PaperLayoutId = "board" | "full" | "margins" | "swatches";

export const PAPER_LAYOUTS: readonly { id: PaperLayoutId; label: string }[] = [
  { id: "board", label: "Board" },
  { id: "full", label: "Full page" },
  { id: "margins", label: "With margins" },
  { id: "swatches", label: "Color names" },
];

/** The most colors a sheet lists with their names (a colorway keeps up to 16). */
export const MAX_SWATCHES = 12;

/** A rectangle in mm, from the page's top-left (bleed included). */
export interface BoxMm {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SheetInput {
  preset: PresetId;
  orientation: Orientation;
  layout: PaperLayoutId;
  /** Bleed on every side, mm (0 or the preset's 3). */
  bleedMm: number;
  /** The picture's size in pixels; null before one is chosen. */
  picture: { widthPx: number; heightPx: number; label?: string } | null;
  /** Margins only: a caption line under the picture. */
  caption: boolean;
  /** Swatches only: how many colors are listed (at most MAX_SWATCHES); default 4. */
  swatches?: number;
}

/** One listed color on the swatches sheet: its chip, then its name over its hex. */
export interface SwatchRow {
  chip: BoxMm;
  name: BoxMm;
  hex: BoxMm;
}

export interface SheetLayout {
  trim: PageSize;
  page: PageSize;
  bleedMm: number;
  /** Where the picture shows (it is cropped to this box for board and full). */
  pictureBox: BoxMm | null;
  /** The whole picture as drawn: larger than the box when cropped. */
  imageRect: BoxMm | null;
  /** How the picture fills its box. */
  fit: "cover" | "contain";
  titleBox: BoxMm | null;
  /** The label over the palette (board) or the caption line (margins). */
  captionBox: BoxMm | null;
  /** The palette's cells (board), up to four. */
  paletteBoxes: BoxMm[];
  /** The listed colors (swatches), one row per color. */
  swatchRows: SwatchRow[];
  /** The colors' names (the hex is set a little smaller), in mm. */
  swatchTextSizeMm: number;
  /** Type sizes in mm. */
  titleSizeMm: number;
  captionSizeMm: number;
  /** True when artwork runs to the trim edge (the bleed check's input). */
  contentTouchesEdge: boolean;
}

/** The trim in the orientation chosen. Throws for the fabric sample, which has no sheet. */
export function sheetTrim(preset: PresetId, orientation: Orientation): PageSize {
  const page = presetPage(preset);
  if (!page) throw new Error(`"${preset}" is printed on fabric; it has no sheet.`);
  const short = Math.min(page.widthMm, page.heightMm);
  const long = Math.max(page.widthMm, page.heightMm);
  return orientation === "landscape" ? { widthMm: long, heightMm: short } : { widthMm: short, heightMm: long };
}

/** The layout a preset opens on: boards for the boards, the color list for the colorway sheet, margins for the rest. */
export function defaultPaperLayout(preset: PresetId): PaperLayoutId {
  if (preset === "colorway_sheet") return "swatches";
  return preset === "a3_jury_board" || preset === "a2_display_board" ? "board" : "margins";
}

export function sheetLayout(input: SheetInput): SheetLayout {
  const trim = sheetTrim(input.preset, input.orientation);
  const bleed = Math.max(0, input.bleedMm);
  const page = { widthMm: trim.widthMm + 2 * bleed, heightMm: trim.heightMm + 2 * bleed };
  const short = Math.min(trim.widthMm, trim.heightMm);
  // Inside the trim, from the page's corner.
  const inner = { x: bleed, y: bleed, width: trim.widthMm, height: trim.heightMm };
  const base: SheetLayout = {
    trim,
    page,
    bleedMm: bleed,
    pictureBox: null,
    imageRect: null,
    fit: "cover",
    titleBox: null,
    captionBox: null,
    paletteBoxes: [],
    swatchRows: [],
    swatchTextSizeMm: 0,
    titleSizeMm: short * (30 / 424),
    captionSizeMm: short * (11 / 424),
    contentTouchesEdge: false,
  };

  if (input.layout === "full") {
    const box = { x: 0, y: 0, width: page.widthMm, height: page.heightMm };
    return {
      ...base,
      pictureBox: box,
      imageRect: input.picture ? coverRect(box, input.picture) : null,
      fit: "cover",
      contentTouchesEdge: input.picture !== null,
    };
  }

  if (input.layout === "margins") {
    const margin = short * 0.05;
    const captionHeight = input.caption ? base.captionSizeMm * 2.4 : 0;
    const box = {
      x: inner.x + margin,
      y: inner.y + margin,
      width: inner.width - 2 * margin,
      height: inner.height - 2 * margin - captionHeight,
    };
    const imageRect = input.picture ? containRect(box, input.picture) : null;
    return {
      ...base,
      pictureBox: imageRect ?? box,
      imageRect,
      fit: "contain",
      captionBox: input.caption
        ? { x: box.x, y: box.y + box.height + base.captionSizeMm * 0.9, width: box.width, height: base.captionSizeMm * 1.5 }
        : null,
    };
  }

  // Board, and the swatches sheet, which shares its picture, title and label.
  const padding = short * (24 / 424);
  const gap = short * (16 / 424);
  const content = {
    x: inner.x + padding,
    y: inner.y + padding,
    width: inner.width - 2 * padding,
    height: inner.height - 2 * padding,
  };
  const landscape = trim.widthMm >= trim.heightMm;
  const half = landscape
    ? { width: (content.width - gap) / 2, height: content.height }
    : { width: content.width, height: (content.height - gap) / 2 };
  const pictureBox = { x: content.x, y: content.y, ...half };
  const text = landscape
    ? { x: content.x + half.width + gap, y: content.y, ...half }
    : { x: content.x, y: content.y + half.height + gap, ...half };
  const titleHeight = base.titleSizeMm * 2.2;
  const labelGap = short * (10 / 424);
  const titleBox = { x: text.x, y: text.y, width: text.width, height: titleHeight };
  const captionBox = { x: text.x, y: text.y + titleHeight + labelGap, width: text.width, height: base.captionSizeMm * 1.4 };
  const gridTop = captionBox.y + captionBox.height + labelGap;
  const pictured = {
    ...base,
    pictureBox,
    imageRect: input.picture ? coverRect(pictureBox, input.picture) : null,
    fit: "cover" as const,
    titleBox,
    captionBox,
  };

  if (input.layout === "swatches") {
    const count = Math.max(1, Math.min(MAX_SWATCHES, Math.round(input.swatches ?? 4)));
    const listHeight = text.y + text.height - gridTop;
    // Rows as tall as the space allows, never taller than a 40 px row of the mockup's board.
    const rowHeight = Math.min(listHeight / count, short * (40 / 424));
    const chipSize = rowHeight * 0.78;
    const textSize = Math.min(base.captionSizeMm * 1.1, chipSize * 0.34);
    const textGap = short * (10 / 424);
    const swatchRows = Array.from({ length: count }, (_, index): SwatchRow => {
      const top = gridTop + index * rowHeight + (rowHeight - chipSize) / 2;
      const textX = text.x + chipSize + textGap;
      const textWidth = text.width - chipSize - textGap;
      // Room for a line at the PDF's 1.3 line height and some: a line taller than its box is dropped.
      const nameHeight = textSize * 1.5;
      const hexHeight = textSize * 0.9 * 1.5;
      const textTop = top + (chipSize - nameHeight - hexHeight) / 2;
      return {
        chip: { x: text.x, y: top, width: chipSize, height: chipSize },
        name: { x: textX, y: textTop, width: textWidth, height: nameHeight },
        hex: { x: textX, y: textTop + nameHeight, width: textWidth, height: hexHeight },
      };
    });
    return { ...pictured, swatchRows, swatchTextSizeMm: textSize };
  }

  const cellGap = short * (6 / 424);
  const grid = { x: text.x, y: gridTop, width: text.width, height: text.y + text.height - gridTop };
  const cellWidth = (grid.width - cellGap) / 2;
  const cellHeight = (grid.height - cellGap) / 2;
  const paletteBoxes = [0, 1, 2, 3].map((index) => ({
    x: grid.x + (index % 2) * (cellWidth + cellGap),
    y: grid.y + Math.floor(index / 2) * (cellHeight + cellGap),
    width: cellWidth,
    height: cellHeight,
  }));
  return { ...pictured, paletteBoxes };
}

/** The picture scaled to cover the box, centred (cropped by the box). */
export function coverRect(box: BoxMm, picture: { widthPx: number; heightPx: number }): BoxMm {
  const scale = Math.max(box.width / picture.widthPx, box.height / picture.heightPx);
  return centred(box, picture.widthPx * scale, picture.heightPx * scale);
}

/** The picture scaled to fit inside the box, centred. */
export function containRect(box: BoxMm, picture: { widthPx: number; heightPx: number }): BoxMm {
  const scale = Math.min(box.width / picture.widthPx, box.height / picture.heightPx);
  return centred(box, picture.widthPx * scale, picture.heightPx * scale);
}

function centred(box: BoxMm, width: number, height: number): BoxMm {
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

/**
 * The fonts a sheet's PDF embeds: the title in Instrument Serif, the rest in Hanken Grotesk,
 * and the colors' hex codes in IBM Plex Mono. react-pdf embeds every face it draws.
 */
export function sheetFonts(layout: Pick<SheetLayout, "titleBox" | "captionBox"> & Partial<Pick<SheetLayout, "swatchRows">>): PdfFont[] {
  const fonts: PdfFont[] = [];
  const swatches = (layout.swatchRows?.length ?? 0) > 0;
  if (layout.titleBox) fonts.push({ name: "Instrument Serif", embedded: true });
  if (layout.captionBox || swatches) fonts.push({ name: "Hanken Grotesk", embedded: true });
  if (swatches) fonts.push({ name: "IBM Plex Mono", embedded: true });
  return fonts;
}

/** The paper checks' input for this sheet (src/lib/preflight, paperPreflight). */
export function sheetPreflightInput(input: SheetInput, layout: SheetLayout): PaperPreflightInput {
  const images: PlacedImage[] =
    input.picture && layout.imageRect
      ? [
          {
            label: input.picture.label,
            widthPx: input.picture.widthPx,
            heightPx: input.picture.heightPx,
            placedWidthMm: layout.imageRect.width,
            placedHeightMm: layout.imageRect.height,
          },
        ]
      : [];
  return {
    preset: input.preset,
    page: layout.page,
    bleedMm: layout.bleedMm,
    contentTouchesEdge: layout.contentTouchesEdge,
    images,
    fonts: sheetFonts(layout),
  };
}

/** The pixels a picture needs on its longest side to print at `dpi` in its rect, never more than it has. */
export function pixelsNeeded(
  rect: BoxMm,
  picture: { widthPx: number; heightPx: number },
  dpi = presetById("a3_jury_board").dpi,
): number {
  const longestMm = Math.max(rect.width, rect.height);
  const wanted = Math.ceil((longestMm / 25.4) * dpi);
  return Math.min(wanted, Math.max(picture.widthPx, picture.heightPx));
}

/** mm to PDF points. */
export function mmToPt(mm: number): number {
  return (mm / 25.4) * 72;
}
