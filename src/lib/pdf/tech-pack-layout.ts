import { formatCm, isPlaceholderText } from "@/components/studio/tech-pack/model";
import { STUDIO_TIME_ZONE } from "../dates";
import type { BomLine, Measurement } from "../types";
import { CHAR_WIDTH, estimateLines, estimateMeasure, wrapLines, type Measure } from "./layout";
import { A4_LANDSCAPE } from "./theme";

// The tech pack PDF's pure layout (docs/SCREENS.md §10). A4 landscape, as the builder lays
// it out (TechPack.dc.html): the flats on the left beside the measurement chart, then the
// bill of materials. Portrait would put the flats above the chart: a chart with six size
// columns and a readable point-of-measure column needs about 430pt, which leaves no room
// beside the flats on a 515pt portrait measure, so the flats and the numbers they letter
// would sit on different parts of the page (and often on different pages). Landscape is
// also how factory spec sheets are usually laid out.
//
// The chart and the bill of materials run on to more pages when they are long: rows are
// never split, and each page repeats its table's header.

export const TP_PAGE = A4_LANDSCAPE;
export const TP_MARGIN = 36;
/**
 * The header: the project line, the look name and the rule under them, at least `height`
 * tall; a look name on two lines makes it taller (headerHeight).
 */
export const TP_HEADER = { height: 64, gap: 18, project: 13, nameGap: 5, padBottom: 12, rule: 1 } as const;
export const TP_FOOTER = { height: 10, gap: 14 } as const;

/** The look name: serif 28 on one line, smaller for a long one, on two lines at 20 and down to 14 at most. */
export const LOOK_NAME = { width: 520, size: 28, oneLine: 20, floor: 14, lineHeight: 1.1 } as const;

export interface LookNameType {
  size: number;
  lines: number;
}

/**
 * The look name's size and lines: 28pt while it fits one line; then smaller in steps down to
 * 20 to keep it on one; past that on two lines, smaller again if it must, so the whole name
 * always shows (the store keeps 120 characters). It names the garment for the factory, so it
 * is never cut.
 */
export function lookNameType(name: string, measure: Measure = estimateMeasure): LookNameType {
  const lines = (size: number) => Math.max(1, wrapLines(name, "serif", size, LOOK_NAME.width, measure));
  let size: number = LOOK_NAME.size;
  while (size > LOOK_NAME.oneLine && lines(size) > 1) size = Math.max(LOOK_NAME.oneLine, Math.round(size * 0.9 * 10) / 10);
  while (size > LOOK_NAME.floor && lines(size) > 2) size = Math.max(LOOK_NAME.floor, Math.round(size * 0.9 * 10) / 10);
  return { size, lines: lines(size) };
}

/** The header's height for a look name set as `type`. */
export function headerHeight(type: LookNameType): number {
  const name = type.lines * type.size * (type.lines > 1 ? LOOK_NAME.lineHeight : 1);
  return Math.max(
    TP_HEADER.height,
    Math.ceil(TP_HEADER.project + TP_HEADER.nameGap + name + TP_HEADER.padBottom + TP_HEADER.rule),
  );
}

/** The content's height under a header `header` tall. */
export function contentHeight(header: number = TP_HEADER.height): number {
  return TP_PAGE.height - TP_MARGIN * 2 - header - TP_HEADER.gap - TP_FOOTER.height - TP_FOOTER.gap;
}

export const TP_CONTENT = {
  width: TP_PAGE.width - TP_MARGIN * 2,
  /** Under a one-line look name. */
  height: contentHeight(),
} as const;

/** The flats panel on the first page, and the gap to the tables. */
export const FLATS_PANEL = { width: 318, gap: 24 } as const;

/** The tables' column on the first page. */
export const FIRST_TABLE_WIDTH = TP_CONTENT.width - FLATS_PANEL.width - FLATS_PANEL.gap;

/**
 * Table type: 9pt cells, 5pt padding above and below, 6pt either side; number cells (the
 * sizes, the tolerance) 4pt either side, so a column holds "102.75".
 */
export const CELL = { size: 9, lineHeight: 1.35, padY: 5, padX: 6, numberPadX: 4, rule: 0.75 } as const;
/** A section: its title (12pt 600), the gap under it, and the line under the table. */
export const SECTION = { title: 16, titleGap: 8, header: 24, note: 18, gap: 20 } as const;

/**
 * Size columns: 44pt, narrowing for many sizes to 41pt, which still holds the longest value
 * the store takes ("999.75", six mono characters, 32.4pt, plus the number padding). The
 * tolerance column fits "Tol. +/-".
 */
export const SIZE_WIDTH = { max: 44, min: 41 } as const;
const TOL_WIDTH = 54;
/** What the point of measure keeps before the size columns narrow. */
const NAME_WIDTH = 128;

export interface TableColumn {
  key: string;
  label: string;
  width: number;
  align: "left" | "right";
  /** Values in mono (measurements, quantities). */
  mono: boolean;
  /** Numbers: one line, never wrapped, with the narrower number padding. */
  number?: boolean;
  /** The sample size column, highlighted (TechPack.dc.html:70). */
  sample?: boolean;
}

/**
 * The measurement chart's columns: the point of measure, one per size in the pack's order
 * (the sample size marked), and the tolerance. The point of measure takes what is left; with
 * many sizes in a narrow table the size columns narrow first, so the chart always fits.
 */
export function measurementColumns(sizes: readonly string[], sampleSize: string, width: number): TableColumn[] {
  const sizeWidth = Math.min(
    SIZE_WIDTH.max,
    Math.max(SIZE_WIDTH.min, (width - TOL_WIDTH - NAME_WIDTH) / Math.max(1, sizes.length)),
  );
  const name = width - sizes.length * sizeWidth - TOL_WIDTH;
  return [
    { key: "point", label: "Point of measure", width: name, align: "left", mono: true },
    ...sizes.map((size) => ({
      key: `size-${size}`,
      label: size,
      width: sizeWidth,
      align: "right" as const,
      mono: true,
      number: true,
      sample: size === sampleSize,
    })),
    { key: "tolerance", label: "Tol. +/-", width: TOL_WIDTH, align: "right", mono: true, number: true },
  ];
}

/** A chart row's cells, in column order: "A  Bust", each size's value (blank when none), the tolerance. */
export function measurementCells(measurement: Measurement, sizes: readonly string[]): string[] {
  const point = [measurement.code, measurement.name].filter((part) => part.trim()).join("  ");
  return [point, ...sizes.map((size) => formatCm(measurement.values[size])), formatCm(measurement.tolerance)];
}

/** Rows worth printing: a point of measure with a name or a value. */
export function printableMeasurements(measurements: readonly Measurement[]): Measurement[] {
  return measurements.filter(
    (measurement) =>
      measurement.name.trim() !== "" || Object.values(measurement.values).some((value) => value !== undefined),
  );
}

/** The bill of materials' columns: item, details (what is left), quantity per garment. */
export function bomColumns(width: number): TableColumn[] {
  const item = Math.round(width * 0.28);
  const qty = 92;
  return [
    { key: "item", label: "Item", width: item, align: "left", mono: false },
    { key: "details", label: "Details", width: width - item - qty, align: "left", mono: false },
    { key: "qty", label: "Qty per garment", width: qty, align: "right", mono: true },
  ];
}

/** A bill of materials row's cells. A bracketed placeholder ("[qty]") prints blank, as the builder shows it. */
export function bomCells(line: BomLine): string[] {
  const show = (text: string) => (isPlaceholderText(text) ? "" : text.trim());
  return [show(line.item), show(line.details), show(line.qty)];
}

/** Lines worth printing: any cell filled in. */
export function printableBom(bom: readonly BomLine[]): BomLine[] {
  return bom.filter((line) => bomCells(line).some((cell) => cell !== ""));
}

/** A cell's padding either side. */
export function cellPadX(column: TableColumn): number {
  return column.number ? CELL.numberPadX : CELL.padX;
}

/** A row's height: its tallest cell, at the cell type, plus padding and its rule. A number takes one line. */
export function rowHeight(cells: string[], columns: TableColumn[]): number {
  const lines = Math.max(
    1,
    ...cells.map((text, index) => {
      const column = columns[index];
      if (column.number) return 1;
      const charWidth = column.mono ? CHAR_WIDTH.mono : CHAR_WIDTH.sans;
      return estimateLines(text, CELL.size, column.width - cellPadX(column) * 2, charWidth);
    }),
  );
  return lines * CELL.size * CELL.lineHeight + CELL.padY * 2 + CELL.rule;
}

/** A slice of a table's rows on one page: [start, end). */
export type RowRange = [number, number];

export interface TechPackPagePlan {
  /** The flats panel: the first page only. */
  flats: boolean;
  measurements: RowRange | null;
  bom: RowRange | null;
}

/**
 * The tech pack's pages. The first page has the flats and, beside them, as much of the
 * measurement chart as fits, then the bill of materials if it fits after it. What does not
 * fit continues on full-width pages, the chart first. A section starts on a new page rather
 * than leave only its title and header at the foot of one.
 */
export function planTechPackPages(
  measurements: readonly Measurement[],
  bom: readonly BomLine[],
  sizes: readonly string[],
  sampleSize: string,
  /** The content's height: under the header the look name needs (contentHeight). */
  height: number = TP_CONTENT.height,
): TechPackPagePlan[] {
  const pages: TechPackPagePlan[] = [{ flats: true, measurements: null, bom: null }];
  const sections: { key: "measurements" | "bom"; heights: (width: number) => number[]; extra: number }[] = [
    {
      key: "measurements",
      heights: (width) => {
        const columns = measurementColumns(sizes, sampleSize, width);
        return measurements.map((measurement) => rowHeight(measurementCells(measurement, sizes), columns));
      },
      // The "Sample size M highlighted" note under the chart.
      extra: SECTION.note,
    },
    {
      key: "bom",
      heights: (width) => {
        const columns = bomColumns(width);
        return bom.map((line) => rowHeight(bomCells(line), columns));
      },
      extra: 0,
    },
  ];

  let page = pages[0];
  let used = 0;
  const room = () => height - used;
  const width = () => (page.flats ? FIRST_TABLE_WIDTH : TP_CONTENT.width);
  const newPage = () => {
    page = { flats: false, measurements: null, bom: null };
    pages.push(page);
    used = 0;
  };

  for (const section of sections) {
    const rows = section.key === "measurements" ? measurements.length : bom.length;
    let start = 0;
    while (start < rows) {
      // Row heights follow the page's table width.
      const heights = section.heights(width());
      // The note under a table goes with its last row.
      const need = (index: number) => heights[index] + (index + 1 === rows ? section.extra : 0);
      const top = (used > 0 ? SECTION.gap : 0) + SECTION.title + SECTION.titleGap + SECTION.header;
      // Not even one row fits under the title here: the section starts on the next page. (On
      // an empty page it goes in whatever it measures; a row is never lost.)
      if (used > 0 && top + need(start) > room()) {
        newPage();
        continue;
      }
      used += top;
      let end = start;
      while (end < rows && (end === start || need(end) <= room())) {
        used += heights[end];
        end += 1;
      }
      if (end === rows) used += section.extra;
      page[section.key] = [start, end];
      start = end;
      if (start < rows) newPage();
    }
  }

  return pages;
}

/** "Sep 28, 2026": the day the pack was last saved, in the Studio's zone, as the Studio writes dates. */
export function packDate(updatedAt: string, timeZone: string = STUDIO_TIME_ZONE): string {
  const date = new Date(updatedAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
}
