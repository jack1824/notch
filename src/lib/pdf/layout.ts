import { contrastRatio } from "../color";
import type { ChapterView, PictureView } from "../data/public";
import { titleWeight, type PortfolioTemplate, type TemplateFont } from "../templates";
import type { Hex } from "../types";
import { A4_LANDSCAPE } from "./theme";

// The project PDF's pure layout (docs/SCREENS.md §8: "one page per chapter, A4 landscape"):
// which pages the document has, how pictures share a page, how long text is measured before
// it is drawn, and the file names. The react-pdf document (./ProjectDocument.tsx) draws what
// this plans, so the rules are tested here without rendering.
//
// A chapter is one page: its text in a column beside its pictures, as on the public project
// page (Portfolio.dc.html:61-80). It takes more pages only when it must: pictures past what
// one page holds continue on the next page, and text too long for the column gets a page of
// its own (where it can run on), with the pictures after it.

// ---------------------------------------------------------------------------------------
// Geometry, in points
// ---------------------------------------------------------------------------------------

export const PAGE = A4_LANDSCAPE;

/** Page margins and the running head and foot. */
export const MARGIN = { x: 40, top: 30, bottom: 28 } as const;
/** Height of the running head and foot lines, and their gap to the content. */
export const RUNNING = { height: 10, gap: 22 } as const;

/** The content box between the running head and foot. */
export const CONTENT = {
  x: MARGIN.x,
  y: MARGIN.top + RUNNING.height + RUNNING.gap,
  width: PAGE.width - MARGIN.x * 2,
  height: PAGE.height - MARGIN.top - MARGIN.bottom - (RUNNING.height + RUNNING.gap) * 2,
} as const;

/** The text column beside the pictures, and the gap between them. */
export const COLUMN = { width: 236, gap: 32 } as const;

/** The picture area beside the column. */
export const PICTURE_AREA = { width: CONTENT.width - COLUMN.width - COLUMN.gap, height: CONTENT.height } as const;

/** Gap between pictures (Portfolio.dc.html:72, 12px). */
export const TILE_GAP = 9;

/** Body text in the column: size and line height. */
export const BODY = { size: 10.5, lineHeight: 1.6 } as const;
/**
 * A text-only chapter sets its text larger, in a wider measure where the pictures would be:
 * a short text as a standfirst, a long one at about 70 characters a line.
 */
export const TEXT_PAGE = {
  width: 420,
  short: { size: 19, lineHeight: 1.4 },
  long: { size: 12, lineHeight: 1.6 },
  /** Up to this many characters, in at most two paragraphs, a text is short. */
  shortLength: 320,
} as const;

/** The type of a text page's body: large for a short text, reading size for a long one. */
export function textPageType(body: string | null): { size: number; lineHeight: number } {
  const paragraphs = paragraphsOf(body);
  const length = paragraphs.reduce((sum, paragraph) => sum + paragraph.length, 0);
  return paragraphs.length <= 2 && length <= TEXT_PAGE.shortLength ? TEXT_PAGE.short : TEXT_PAGE.long;
}

/** Palette rows: an 18pt chip with its name and hex beside it, 6pt apart. */
export const PALETTE_ROW = { chip: 18, gap: 6 } as const;

/** Gap between the blocks of the column (heading, body, palette, table). */
export const BLOCK_GAP = 14;

/** The tech pack excerpt table in the column: header row, body rows, the note under it. */
export const EXCERPT_TABLE = { header: 22, row: 21, note: 16 } as const;

/** Line-up (Runway): the text band over the row of looks. */
export const LINEUP = { headingWidth: 300, bodyWidth: 400, gap: 24, minTiles: 300 } as const;

/** The palette as a row of swatches under the text in a line-up's band: each 70 wide, 46 tall. */
export const PALETTE_SWATCH = { width: 70, height: 46, gap: 12 } as const;

// ---------------------------------------------------------------------------------------
// Text measuring
// ---------------------------------------------------------------------------------------

/**
 * Average advance of a character, as a share of the font size, per face: measured on the
 * registered fonts for running English (Instrument Serif 0.33, Bodoni Moda 0.47, Space
 * Grotesk bold 0.48, IBM Plex Mono 0.6, Hanken Grotesk 0.44), then made about a tenth wider,
 * so an estimate errs toward "does not fit" and text never runs off its page.
 */
export const CHAR_WIDTH: Record<TemplateFont | "sans", number> = {
  serif: 0.38,
  bodoni: 0.51,
  space: 0.53,
  mono: 0.6,
  sans: 0.48,
};

/** Words longer than this may break inside (breakParts); the quantity column of the tech pack holds 14 mono characters. */
export const LONG_WORD = 14;
/** A run of letters and digits at least this long (an id, a code in a URL) may break between any two of them. */
export const LONG_RUN = 20;

/** Characters a long word may break after: a URL's slashes, a code's hyphens and underscores. */
const BREAK_AFTER = /[/\\\-_?&=#:;,~|+]/;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const LONG_RUN_PATTERN = new RegExp(`([A-Za-z0-9]{${LONG_RUN},})`);

/**
 * The pieces a word may break into across lines, joined they are the word. A word of up to
 * LONG_WORD characters keeps whole (type is set without hyphens). A longer one (a URL, a
 * supplier's code) breaks after its slashes, hyphens and other separators, before a dot
 * inside it ("indiamart|.com"), and anywhere in a run of LONG_RUN letters and digits, so it
 * never runs out of its column. react-pdf breaks there with nothing added (./fonts.ts).
 */
export function breakParts(word: string): string[] {
  if (word.length <= LONG_WORD) return [word];
  const chars = [...word];
  const parts: string[] = [];
  let part = "";
  chars.forEach((char, index) => {
    const previous = chars[index - 1] ?? "";
    const next = chars[index + 1];
    if (char === "." && part && LETTER_OR_DIGIT.test(previous) && next !== undefined && LETTER_OR_DIGIT.test(next)) {
      parts.push(part);
      part = "";
    }
    part += char;
    if (BREAK_AFTER.test(char) && next !== undefined && !BREAK_AFTER.test(next) && next !== ".") {
      parts.push(part);
      part = "";
    }
  });
  if (part) parts.push(part);
  return parts.flatMap((piece) =>
    piece
      .split(LONG_RUN_PATTERN)
      .filter(Boolean)
      .flatMap((run) => (run.length >= LONG_RUN && /^[A-Za-z0-9]+$/.test(run) ? [...run] : [run])),
  );
}

/**
 * How many lines `text` takes at `size` in a box `width` wide: words fill a line until the
 * next one would not fit. A long word breaks where breakParts lets it, each piece going on
 * the line while it fits; a piece longer than a line takes the lines it needs. Paragraphs
 * and line breaks start new lines. An empty text takes none.
 */
export function estimateLines(text: string, size: number, width: number, charWidth: number): number {
  const perLine = Math.max(1, Math.floor(width / (size * charWidth)));
  let lines = 0;
  for (const line of text.split("\n")) {
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let used = 0;
    lines += 1;
    for (const word of words) {
      breakParts(word).forEach((part, index) => {
        const space = index === 0 && used > 0 ? 1 : 0;
        if (used > 0 && used + space + part.length <= perLine) {
          used += space + part.length;
          return;
        }
        if (used > 0) lines += 1;
        lines += Math.ceil(part.length / perLine) - 1;
        used = part.length % perLine || perLine;
      });
    }
  }
  return lines;
}

/** The student's text as paragraphs: blank lines split them, single line breaks stay. */
export function paragraphsOf(body: string | null | undefined): string[] {
  if (!body) return [];
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) =>
      paragraph
        .split("\n")
        .map((line) => line.trim())
        .join("\n")
        .trim(),
    )
    .filter(Boolean);
}

/** Height of paragraphs at a size and line height, with `gap` between paragraphs. */
export function textHeight(paragraphs: string[], size: number, lineHeight: number, width: number, gap: number): number {
  if (paragraphs.length === 0) return 0;
  const lines = paragraphs.reduce((sum, paragraph) => sum + estimateLines(paragraph, size, width, CHAR_WIDTH.sans), 0);
  return lines * size * lineHeight + gap * (paragraphs.length - 1);
}

// ---------------------------------------------------------------------------------------
// The template's type
// ---------------------------------------------------------------------------------------

/** The preview page is 620 wide (Generator.dc.html:89); the PDF cover is A4 landscape. */
const COVER_SCALE = PAGE.width / 620;
/** Chapter headings: serif 40 on the public page, 28pt here for the 44px Editorial title. */
const HEADING_SCALE = 28 / 44;

export interface TitleType {
  font: TemplateFont;
  size: number;
  weight: number;
  lineHeight: number;
}

/** The width of `text` in a face at a size, in points. */
export type Measure = (text: string, font: TemplateFont | "sans", size: number) => number;

/**
 * The estimate when the fonts are not at hand: CHAR_WIDTH a character, which errs wide.
 * The renderer passes the real widths (src/lib/pdf/render.tsx), so what is fitted to a box
 * (the cover title, the tech pack's look name) fits it as closely as the face allows.
 */
export const estimateMeasure: Measure = (text, font, size) => text.length * size * CHAR_WIDTH[font];

/**
 * How many lines `text` takes in `width`: words fill a line while the measured line fits,
 * a word wider than a line takes the lines it needs. Line breaks start new lines.
 */
export function wrapLines(text: string, font: TemplateFont | "sans", size: number, width: number, measure: Measure): number {
  let lines = 0;
  for (const line of text.split("\n")) {
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    lines += 1;
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (measure(next, font, size) <= width) {
        current = next;
        continue;
      }
      if (current) lines += 1;
      const wide = measure(word, font, size);
      lines += Math.max(0, Math.ceil(wide / width) - 1);
      current = wide > width ? "" : word;
    }
  }
  return lines;
}

/**
 * The cover title in the template's face, at the preview's size scaled to the page, made
 * smaller in steps until it takes at most `maxLines` lines in `width`.
 */
export function coverTitleType(
  template: PortfolioTemplate,
  title: string,
  width: number,
  maxLines = 4,
  measure: Measure = estimateMeasure,
): TitleType {
  const type = fitTitle(template, template.titleSize * COVER_SCALE, (size) =>
    wrapLines(title, template.font, size, width, measure) <= maxLines,
  );
  // The preview sets the title solid (Generator.dc.html:90, line-height 1).
  return { ...type, lineHeight: 1 };
}

/** A chapter heading in the template's face, keeping the templates' relative sizes. */
export function headingType(template: PortfolioTemplate, heading: string, width: number, maxLines = 4): TitleType {
  const charWidth = CHAR_WIDTH[template.font];
  return fitTitle(
    template,
    template.titleSize * HEADING_SCALE,
    (size) => estimateLines(heading, size, width, charWidth) <= maxLines,
  );
}

function fitTitle(template: PortfolioTemplate, start: number, fits: (size: number) => boolean): TitleType {
  let size = Math.round(start * 10) / 10;
  const floor = start * 0.5;
  while (size > floor && !fits(size)) {
    size = Math.round(size * 0.9 * 10) / 10;
  }
  return { font: template.font, size, weight: titleWeight(template), lineHeight: 1.05 };
}

export function titleHeight(type: TitleType, text: string, width: number): number {
  return estimateLines(text, type.size, width, CHAR_WIDTH[type.font]) * type.size * type.lineHeight;
}

// ---------------------------------------------------------------------------------------
// The cover
// ---------------------------------------------------------------------------------------

/**
 * The cover is the generator's preview page (Generator.dc.html:41-53, 620 x 440) at A4
 * landscape: every length of the preview times COVER.scale. The picture side has the hero;
 * the text side has the kicker, the title, the paragraph and two supporting pictures, and
 * under them the one line the preview has no room for: the student's name and discipline.
 * The two sides share the page as the preview's flex does: each `flex: 1`, the text side's
 * 32px padding on top of its share, so the picture is 278 of 620 and the text side 342.
 */
export const COVER = {
  scale: COVER_SCALE,
  /** The picture side's width. */
  hero: ((620 - 64) / 2) * COVER_SCALE,
  /** The text side's width, padding included. */
  text: PAGE.width - ((620 - 64) / 2) * COVER_SCALE,
  padding: 32 * COVER_SCALE,
  gap: 14 * COVER_SCALE,
  /** The kicker: mono 11, else 12 (Generator.dc.html:88), at the preview's normal leading. */
  kicker: { mono: 11 * COVER_SCALE, other: 12 * COVER_SCALE, lineHeight: 1.3 },
  body: { size: 13 * COVER_SCALE, lineHeight: 1.6 },
  tiles: { height: 110 * COVER_SCALE, gap: 8 * COVER_SCALE },
  credit: { size: 9.5, lineHeight: 1.3, made: 64 },
} as const;

/** The text side's box inside its padding. */
export const COVER_TEXT = { width: COVER.text - COVER.padding * 2, height: PAGE.height - COVER.padding * 2 } as const;

/** A supporting picture's box: two in a row under the text. */
export const COVER_TILE = { width: (COVER_TEXT.width - COVER.tiles.gap) / 2, height: COVER.tiles.height } as const;

export function coverKickerSize(template: PortfolioTemplate): number {
  return template.kicker === "mono" ? COVER.kicker.mono : COVER.kicker.other;
}

export interface CoverLayout {
  title: TitleType;
  /** The paragraph's lines: as many whole lines as the room under the title holds (0 for none). */
  bodyLines: number;
  /** The credit line's lines (its text wraps beside "Made with Notch"). */
  creditLines: number;
}

/**
 * What the cover's text side holds: the title fitted to at most four lines, the credit, and
 * the paragraph cut to the whole lines left between them, as the preview clamps it.
 */
export function coverLayout(
  template: PortfolioTemplate,
  text: { title: string; body: string; credit: string; tiles: boolean },
  measure: Measure = estimateMeasure,
): CoverLayout {
  const title = coverTitleType(template, text.title, COVER_TEXT.width, 4, measure);
  const titleLines = wrapLines(text.title, title.font, title.size, COVER_TEXT.width, measure);
  const creditLines = Math.max(
    1,
    wrapLines(text.credit, "sans", COVER.credit.size, COVER_TEXT.width - COVER.credit.made, measure),
  );
  const blocks = [
    coverKickerSize(template) * COVER.kicker.lineHeight,
    titleLines * title.size * title.lineHeight,
    text.tiles ? COVER.tiles.height : 0,
    creditLines * COVER.credit.size * COVER.credit.lineHeight,
  ].filter((height) => height > 0);
  // The paragraph is one more block, with a gap on each side.
  const room = COVER_TEXT.height - blocks.reduce((sum, height) => sum + height, 0) - COVER.gap * blocks.length;
  const line = COVER.body.size * COVER.body.lineHeight;
  const bodyLines = text.body.trim() ? Math.max(0, Math.floor(room / line)) : 0;
  return { title, bodyLines, creditLines };
}

// ---------------------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------------------

/** Mixes two colors: 0 gives `a`, 1 gives `b`. For rules that sit softly on a template's page. */
export function mixHex(a: Hex, b: Hex, amount: number): Hex {
  const parse = (hex: Hex) => {
    const value = hex.replace(/^#/, "");
    return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
  };
  const [x, y] = [parse(a), parse(b)];
  const t = Math.min(1, Math.max(0, amount));
  return `#${x
    .map((channel, i) => Math.round(channel + (y[i] - channel) * t).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/**
 * Whether a picture's tile needs a hairline to show its edge: its color is so close to the
 * page's that it would melt into it (Raw khadi on the Archive template's paper).
 */
export function tileNeedsEdge(color: Hex, background: Hex): boolean {
  return contrastRatio(color, background) < 1.25;
}

// ---------------------------------------------------------------------------------------
// Pictures on a page
// ---------------------------------------------------------------------------------------

/**
 * How `count` pictures share a box: columns of equal width, each holding one or two
 * pictures stacked. The single pictures come first, so a lone picture leads tall beside
 * stacked pairs (3 → [1, 2], 5 → [1, 2, 2]), and no column is left short.
 */
export function mosaicColumns(count: number, maxColumns: number): number[] {
  if (count <= 0) return [];
  const columns = Math.min(maxColumns, count <= 2 ? count : Math.ceil(count / 2));
  const base = Math.floor(count / columns);
  const extra = count % columns;
  return Array.from({ length: columns }, (_, index) => (index < columns - extra ? base : base + 1));
}

/** A tile's place in its box, in points from the box's top left. */
export interface TileBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The tiles of a mosaic in a box `width` x `height`, in reading order: left to right along
 * the top, then the second row, as the public page's grid reads.
 */
export function mosaicBoxes(count: number, maxColumns: number, width: number, height: number, gap = TILE_GAP): TileBox[] {
  const columns = mosaicColumns(count, maxColumns);
  const columnWidth = (width - gap * (columns.length - 1)) / Math.max(1, columns.length);
  const boxes = columns.flatMap((stack, column) => {
    const tileHeight = (height - gap * (stack - 1)) / stack;
    return Array.from({ length: stack }, (_, row) => ({
      x: column * (columnWidth + gap),
      y: row * (tileHeight + gap),
      width: columnWidth,
      height: tileHeight,
    }));
  });
  return boxes.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** A picture's width over its height, or null when its size is not known. */
export function aspectOf(picture: Pick<PictureView, "width" | "height">): number | null {
  return picture.width > 0 && picture.height > 0 ? picture.width / picture.height : null;
}

/**
 * A picture's shape on the page: a photo's own aspect, which it keeps when it can; null for
 * a color tile (an item without a file), which takes whatever shape its place has.
 */
export function shapeOf(picture: Pick<PictureView, "src" | "width" | "height">): number | null {
  return picture.src ? aspectOf(picture) : null;
}

/** Side by side at one height, as large as the box allows. */
function rowOf(aspects: number[], width: number, height: number, gap: number): TileBox[] {
  const tileHeight = Math.min(height, (width - gap * (aspects.length - 1)) / aspects.reduce((sum, aspect) => sum + aspect, 0));
  let x = 0;
  return aspects.map((aspect) => {
    const box = { x, y: 0, width: aspect * tileHeight, height: tileHeight };
    x += box.width + gap;
    return box;
  });
}

/** Stacked at one width, as large as the box allows. */
function columnOf(aspects: number[], width: number, height: number, gap: number): TileBox[] {
  const tileWidth = Math.min(width, (height - gap * (aspects.length - 1)) / aspects.reduce((sum, aspect) => sum + 1 / aspect, 0));
  let y = 0;
  return aspects.map((aspect) => {
    const box = { x: 0, y, width: tileWidth, height: tileWidth / aspect };
    y += box.height + gap;
    return box;
  });
}

const areaOf = (boxes: TileBox[]) => boxes.reduce((sum, box) => sum + box.width * box.height, 0);

/**
 * Where a page's pictures go, in a box `width` x `height`.
 *
 * - One or two photos are never cropped: side by side or stacked, whichever shows them
 *   larger, against the page's outer edge (`align`) and centered top to bottom, so a pair of
 *   different shapes sits in the middle of its space rather than leaving the bottom of the
 *   page empty. A color tile beside a photo takes the photo's shape.
 * - Color tiles alone, and three pictures or more, share the box as a mosaic, each cropped to
 *   its tile, as the public page's grid does.
 */
export function pictureBoxes(
  aspects: readonly (number | null)[],
  maxColumns: number,
  width: number,
  height: number,
  align: "start" | "end" | "center",
  gap = TILE_GAP,
): TileBox[] {
  const count = aspects.length;
  const known = aspects.filter((aspect): aspect is number => aspect !== null && aspect > 0);
  if (count === 0) return [];
  if (count > 2 || known.length === 0) return mosaicBoxes(count, maxColumns, width, height, gap);
  const shared = known.reduce((sum, aspect) => sum + aspect, 0) / known.length;
  const shapes = aspects.map((aspect) => (aspect !== null && aspect > 0 ? aspect : shared));
  const row = rowOf(shapes, width, height, gap);
  const column = columnOf(shapes, width, height, gap);
  const boxes = count > 1 && areaOf(column) > areaOf(row) ? column : row;
  const used = {
    width: Math.max(...boxes.map((box) => box.x + box.width)),
    height: Math.max(...boxes.map((box) => box.y + box.height)),
  };
  const dx = align === "end" ? width - used.width : align === "center" ? (width - used.width) / 2 : 0;
  const dy = (height - used.height) / 2;
  return boxes.map((box) => ({ ...box, x: box.x + dx, y: box.y + dy }));
}

/**
 * A line-up (Runway, "full-height looks in sequence"): every picture in one row, full height,
 * at most 3:4 wide, from the left.
 */
export function lineupBoxes(count: number, width: number, height: number, gap = TILE_GAP): TileBox[] {
  if (count <= 0) return [];
  const tileWidth = Math.min((width - gap * (count - 1)) / count, height * 0.75);
  return Array.from({ length: count }, (_, index) => ({ x: index * (tileWidth + gap), y: 0, width: tileWidth, height }));
}

// ---------------------------------------------------------------------------------------
// The page plan
// ---------------------------------------------------------------------------------------

/** Where a page's pictures go. */
export type Arrangement =
  /** In a mosaic beside the text column (the template's direction decides the side). */
  | "beside"
  /** In one row under the text band (Runway). */
  | "lineup"
  /** Across the whole page: pictures that continue a chapter. */
  | "full"
  /** No pictures: a text page. */
  | "none";

export interface CoverPage {
  kind: "cover";
}

export interface ChapterPage {
  kind: "chapter";
  /** Index into the view's chapters. */
  chapter: number;
  /** The heading, the student's text and the palette: on the chapter's first page. */
  text: boolean;
  /** The tech pack excerpt: the flat (the first tile) and the measurement table. */
  techPack: boolean;
  pictures: PictureView[];
  arrangement: Arrangement;
  /** Most pictures in a mosaic column pair; 2 x this many fit a page. */
  maxColumns: number;
  /** A later page of the chapter ("continued" in the running head). */
  continued: boolean;
}

export type PlannedPage = CoverPage | ChapterPage;

/** Most columns per arrangement and chapter kind; each column holds up to two pictures. */
const COLUMNS = { standard: 3, final: 2, techPack: 2, full: 4, lineup: 4 } as const;

/**
 * The column's height for a chapter: heading, text, palette and the tech pack excerpt, with
 * the gaps between them. Compared with the content height to see whether it fits beside
 * the pictures.
 */
export function columnHeight(chapter: ChapterView, template: PortfolioTemplate, width = COLUMN.width): number {
  const blocks: number[] = [];
  const heading = chapterHeading(chapter);
  blocks.push(titleHeight(headingType(template, heading, width), heading, width));
  const paragraphs = paragraphsOf(chapter.body);
  if (paragraphs.length > 0) blocks.push(textHeight(paragraphs, BODY.size, BODY.lineHeight, width, BODY.size));
  if (chapter.palette && chapter.palette.length > 0) {
    blocks.push(chapter.palette.length * PALETTE_ROW.chip + (chapter.palette.length - 1) * PALETTE_ROW.gap + 6);
  }
  if (chapter.techPack) {
    // "Excerpt from the tech pack." and the table with its note.
    blocks.push(BODY.size * BODY.lineHeight);
    blocks.push(EXCERPT_TABLE.header + chapter.techPack.rows.length * EXCERPT_TABLE.row + EXCERPT_TABLE.note);
  }
  return blocks.reduce((sum, height) => sum + height, 0) + BLOCK_GAP * (blocks.length - 1);
}

/**
 * The line-up's text band: the heading beside the text and, under the text, the palette as
 * a row of swatches; the taller side.
 */
export function lineupBandHeight(chapter: ChapterView, template: PortfolioTemplate): number {
  const heading = chapterHeading(chapter);
  const headingHeight = titleHeight(headingType(template, heading, LINEUP.headingWidth), heading, LINEUP.headingWidth);
  const blocks: number[] = [];
  const paragraphs = paragraphsOf(chapter.body);
  if (paragraphs.length > 0) blocks.push(textHeight(paragraphs, BODY.size, BODY.lineHeight, LINEUP.bodyWidth, BODY.size));
  const colors = chapter.palette?.length ?? 0;
  if (colors > 0) {
    const perRow = Math.max(1, Math.floor((LINEUP.bodyWidth + PALETTE_SWATCH.gap) / (PALETTE_SWATCH.width + PALETTE_SWATCH.gap)));
    const rows = Math.ceil(colors / perRow);
    blocks.push(rows * PALETTE_SWATCH.height + (rows - 1) * 8);
  }
  const side = blocks.reduce((sum, height) => sum + height, 0) + BLOCK_GAP * Math.max(0, blocks.length - 1);
  return Math.max(headingHeight, side);
}

/** A chapter's heading: its tech pack look name, its own title, else the stage's label. */
export function chapterHeading(chapter: ChapterView): string {
  return chapter.techPack?.lookName ?? chapter.title ?? chapter.label;
}

function chunk<T>(list: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < list.length; index += size) chunks.push(list.slice(index, index + size));
  return chunks;
}

/**
 * The project PDF's pages: the cover, then each chapter.
 *
 * - A chapter with pictures (or the tech pack excerpt) is one page: the column beside a
 *   mosaic of up to 6 pictures (4 for final looks, 3 beside the tech pack flat), or, on the
 *   Runway template, the text over a line-up of up to 4. Pictures past that continue on
 *   pages of 8 (4 in a line-up).
 * - A chapter with only text is one text page; long text runs on to the next page.
 * - Text too long for the column gets its own page first; the tech pack excerpt and the
 *   pictures follow on the next.
 */
export function planPages(chapters: ChapterView[], template: PortfolioTemplate): PlannedPage[] {
  const pages: PlannedPage[] = [{ kind: "cover" }];
  const lineup = template.direction === "column";

  chapters.forEach((chapter, index) => {
    const page = (fields: Omit<ChapterPage, "kind" | "chapter">): ChapterPage => ({
      kind: "chapter",
      chapter: index,
      ...fields,
    });
    const hasTechPack = chapter.techPack !== null;

    if (chapter.pictures.length === 0 && !hasTechPack) {
      pages.push(page({ text: true, techPack: false, pictures: [], arrangement: "none", maxColumns: 0, continued: false }));
      return;
    }

    const final = chapter.stage === "final";
    const firstColumns = hasTechPack ? COLUMNS.techPack : final ? COLUMNS.final : COLUMNS.standard;
    // The tech pack flat takes the first tile.
    const firstCapacity = firstColumns * 2 - (hasTechPack ? 1 : 0);
    const useLineup = lineup && !hasTechPack;
    const fits = useLineup
      ? lineupBandHeight(chapter, template) <= CONTENT.height - LINEUP.minTiles - LINEUP.gap
      : columnHeight(chapter, template) <= CONTENT.height;

    let rest = chapter.pictures;
    if (fits) {
      const capacity = useLineup ? COLUMNS.lineup : firstCapacity;
      pages.push(
        page({
          text: true,
          techPack: hasTechPack,
          pictures: rest.slice(0, capacity),
          arrangement: useLineup ? "lineup" : "beside",
          maxColumns: useLineup ? COLUMNS.lineup : firstColumns,
          continued: false,
        }),
      );
      rest = rest.slice(capacity);
    } else {
      pages.push(page({ text: true, techPack: false, pictures: [], arrangement: "none", maxColumns: 0, continued: false }));
      if (hasTechPack) {
        pages.push(
          page({
            text: false,
            techPack: true,
            pictures: rest.slice(0, firstCapacity),
            arrangement: "beside",
            maxColumns: COLUMNS.techPack,
            continued: true,
          }),
        );
        rest = rest.slice(firstCapacity);
      }
    }

    const perPage = useLineup ? COLUMNS.lineup : COLUMNS.full * 2;
    for (const pictures of chunk(rest, perPage)) {
      pages.push(
        page({
          text: false,
          techPack: false,
          pictures,
          arrangement: useLineup ? "lineup" : "full",
          maxColumns: useLineup ? COLUMNS.lineup : COLUMNS.full,
          continued: true,
        }),
      );
    }
  });

  return pages;
}

// ---------------------------------------------------------------------------------------
// Where a page's pictures go
// ---------------------------------------------------------------------------------------

export interface PicturePlacement {
  /** The picture area: its size, in points. */
  width: number;
  height: number;
  /** One box per tile in the area, in reading order: the tech pack flat first when the page has it. */
  boxes: TileBox[];
  /** The tech pack's look tile takes the first box. */
  lookTile: boolean;
  /** A line-up's text band over the looks (0 when the page has none). */
  band: number;
}

/** Where a chapter page's pictures go; null for a text page. */
export function placePictures(page: ChapterPage, chapter: ChapterView, template: PortfolioTemplate): PicturePlacement | null {
  const shapes = page.pictures.map(shapeOf);
  switch (page.arrangement) {
    case "none":
      return null;
    case "full":
      return {
        width: CONTENT.width,
        height: CONTENT.height,
        boxes: pictureBoxes(shapes, page.maxColumns, CONTENT.width, CONTENT.height, "center"),
        lookTile: false,
        band: 0,
      };
    case "lineup": {
      const band = page.text ? Math.ceil(lineupBandHeight(chapter, template)) : 0;
      const height = CONTENT.height - (band > 0 ? band + LINEUP.gap : 0);
      return { width: CONTENT.width, height, boxes: lineupBoxes(page.pictures.length, CONTENT.width, height), lookTile: false, band };
    }
    case "beside": {
      const lookTile = page.techPack && chapter.techPack !== null;
      const boxes = lookTile
        ? mosaicBoxes(page.pictures.length + 1, page.maxColumns, PICTURE_AREA.width, PICTURE_AREA.height)
        : pictureBoxes(
            shapes,
            page.maxColumns,
            PICTURE_AREA.width,
            PICTURE_AREA.height,
            // Against the page's outer edge.
            template.direction === "row-reverse" ? "start" : "end",
          );
      return { width: PICTURE_AREA.width, height: PICTURE_AREA.height, boxes, lookTile, band: 0 };
    }
  }
}

// ---------------------------------------------------------------------------------------
// Pictures for the PDF
// ---------------------------------------------------------------------------------------

/** The longest edge a picture is ever prepared at. */
export const MAX_IMAGE_EDGE = 2400;

/** Print resolution: what a picture is prepared at for the box it fills. */
export const PRINT_DPI = 300;

/**
 * The longest edge, in pixels, a picture needs to fill `box` (in points; cropped to it, as
 * every tile is) at PRINT_DPI: never more than the picture has, nor MAX_IMAGE_EDGE. A picture
 * of unknown size is prepared at MAX_IMAGE_EDGE.
 */
export function printEdge(picture: { width: number; height: number }, box: { width: number; height: number }): number {
  if (!(picture.width > 0 && picture.height > 0)) return MAX_IMAGE_EDGE;
  const pixels = PRINT_DPI / 72;
  const scale = Math.max((box.width * pixels) / picture.width, (box.height * pixels) / picture.height);
  const long = Math.max(picture.width, picture.height);
  return Math.max(1, Math.round(Math.min(MAX_IMAGE_EDGE, long, long * scale)));
}

/** A stored image to prepare for the PDF. */
export interface ImageRequest {
  src: string;
  /** The color its transparent parts sit on. */
  fill: Hex;
  /** Its stored size in pixels (0 when not known), to decode it straight at `edge`. */
  width: number;
  height: number;
  /** The longest edge to prepare it at: what its largest box on the PDF needs. */
  edge: number;
}

/**
 * Every stored image the project PDF draws (the cover's hero and supporting pictures, each
 * chapter's), once each, at the size of the largest box it fills.
 */
export function imageRequests(
  view: { cover: { hero: PictureView; supporting: PictureView[] }; chapters: ChapterView[] },
  template: PortfolioTemplate,
): ImageRequest[] {
  const requests = new Map<string, ImageRequest>();
  const add = (picture: PictureView, box: { width: number; height: number }) => {
    if (!picture.src) return;
    const edge = printEdge(picture, box);
    const known = requests.get(picture.src);
    if (known) known.edge = Math.max(known.edge, edge);
    else requests.set(picture.src, { src: picture.src, fill: picture.color, width: picture.width, height: picture.height, edge });
  };
  add(view.cover.hero, { width: COVER.hero, height: PAGE.height });
  for (const picture of view.cover.supporting) add(picture, COVER_TILE);
  for (const page of planPages(view.chapters, template)) {
    if (page.kind !== "chapter") continue;
    const placement = placePictures(page, view.chapters[page.chapter], template);
    if (!placement) continue;
    const offset = placement.lookTile ? 1 : 0;
    page.pictures.forEach((picture, index) => {
      const box = placement.boxes[index + offset];
      if (box) add(picture, box);
    });
  }
  return [...requests.values()];
}

/** Scales a picture down to fit `max` on its longest edge (never up). */
export function fitWithin(width: number, height: number, max = MAX_IMAGE_EDGE): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// ---------------------------------------------------------------------------------------
// File names and the note under "Downloaded"
// ---------------------------------------------------------------------------------------

/** A slug safe for a file name: lowercase letters, digits and single hyphens. */
export function fileSlug(slug: string): string {
  const safe = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return safe || "project";
}

/** "monsoon-reworked-in-khadi.pdf" */
export function projectPdfName(slug: string): string {
  return `${fileSlug(slug)}.pdf`;
}

/** "monsoon-reworked-in-khadi-tech-pack.pdf" */
export function techPackPdfName(slug: string): string {
  return `${fileSlug(slug)}-tech-pack.pdf`;
}

/**
 * What the student should know about a project PDF, said under "Downloaded ...": pictures
 * that could not be added, or a project that is only its cover so far. Undefined when
 * there is nothing to say.
 */
export function projectPdfNote(chapters: number, missingPictures: number): string | undefined {
  if (missingPictures > 0) {
    return missingPictures === 1
      ? "One picture could not be added and shows as its color."
      : `${missingPictures} pictures could not be added and show as their color.`;
  }
  if (chapters === 0) return "It has only a cover until the project's stages have text or pictures.";
  return undefined;
}
