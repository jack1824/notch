import { describe, expect, it } from "vitest";
import { monsoonLook3 } from "../mock";
import type { BomLine, Measurement } from "../types";
import { CHAR_WIDTH, estimateMeasure, type Measure } from "./layout";
import {
  bomCells,
  bomColumns,
  CELL,
  cellPadX,
  contentHeight,
  FIRST_TABLE_WIDTH,
  headerHeight,
  LOOK_NAME,
  lookNameType,
  measurementCells,
  measurementColumns,
  packDate,
  planTechPackPages,
  printableBom,
  printableMeasurements,
  rowHeight,
  TP_CONTENT,
  TP_HEADER,
} from "./tech-pack-layout";

const pack = monsoonLook3;

function measurement(index: number, name = `Point ${index}`): Measurement {
  return { code: String(index), name, values: { XS: 80, S: 85, M: 90, L: 95 }, tolerance: 1 };
}

describe("measurementColumns", () => {
  it("puts the point of measure first, a column per size in order, then the tolerance", () => {
    const columns = measurementColumns(pack.sizes, pack.sample_size, FIRST_TABLE_WIDTH);
    expect(columns.map((column) => column.label)).toEqual(["Point of measure", "XS", "S", "M", "L", "Tol. +/-"]);
    expect(columns.filter((column) => column.sample).map((column) => column.label)).toEqual(["M"]);
    expect(columns.reduce((sum, column) => sum + column.width, 0)).toBeCloseTo(FIRST_TABLE_WIDTH);
    expect(columns.slice(1).every((column) => column.align === "right" && column.mono)).toBe(true);
  });

  it("fits six sizes beside the flats, keeping the point of measure readable", () => {
    const columns = measurementColumns(["XS", "S", "M", "L", "XL", "XXL"], "M", FIRST_TABLE_WIDTH);
    expect(columns).toHaveLength(8);
    expect(columns[0].width).toBeGreaterThanOrEqual(120);
    expect(columns.reduce((sum, column) => sum + column.width, 0)).toBeCloseTo(FIRST_TABLE_WIDTH);
  });

  it("holds the longest value the store takes in every size and tolerance cell, on one line", () => {
    const columns = measurementColumns(["XS", "S", "M", "L", "XL", "XXL"], "M", FIRST_TABLE_WIDTH);
    // "999.75": six mono characters at 9pt (IBM Plex Mono advances 0.6 em).
    const widest = 6 * 0.6 * CELL.size;
    for (const column of columns.slice(1)) {
      expect(column.number).toBe(true);
      expect(column.width - cellPadX(column) * 2).toBeGreaterThanOrEqual(widest);
    }
    const cells = ["A  Waist", "999.75", "999.75", "999.75", "999.75", "999.75", "999.75", "99.75"];
    expect(rowHeight(cells, columns)).toBeCloseTo(CELL.size * CELL.lineHeight + CELL.padY * 2 + CELL.rule, 5);
    expect(CHAR_WIDTH.mono).toBe(0.6);
  });
});

describe("the look name", () => {
  // Each character as wide as the estimate says.
  const measure: Measure = estimateMeasure;

  it("is serif 28 on one line when it fits", () => {
    expect(lookNameType("Look 3, the rain dress", measure)).toEqual({ size: LOOK_NAME.size, lines: 1 });
    expect(headerHeight(lookNameType("Look 3, the rain dress", measure))).toBe(TP_HEADER.height);
    expect(contentHeight(TP_HEADER.height)).toBe(TP_CONTENT.height);
  });

  it("gets smaller to stay on one line, then takes two lines, and is never cut", () => {
    const sixty = lookNameType("Look 3, the rain dress in hand-block printed khadi with lining", measure);
    expect(sixty.size).toBeLessThan(LOOK_NAME.size);
    expect(sixty.size).toBeGreaterThanOrEqual(LOOK_NAME.oneLine);
    const long = "Look 3, the rain dress in hand-block printed khadi with a cotton mul lining, pintucks at the yoke and bias hem";
    expect(long.length).toBeLessThanOrEqual(120);
    const type = lookNameType(long, measure);
    expect(type.lines).toBe(2);
    expect(type.size).toBeGreaterThanOrEqual(LOOK_NAME.floor);
    // Its header is taller, and the content under it shorter.
    const header = headerHeight(type);
    expect(header).toBeGreaterThan(TP_HEADER.height);
    expect(contentHeight(header)).toBe(TP_CONTENT.height - (header - TP_HEADER.height));
  });

  it("plans the pages under the header it needs", () => {
    const rows = Array.from({ length: 22 }, (_, index) => measurement(index));
    const tall = planTechPackPages(rows, [], pack.sizes, pack.sample_size, contentHeight(TP_HEADER.height + 40));
    const short = planTechPackPages(rows, [], pack.sizes, pack.sample_size);
    expect(tall[0].measurements![1]).toBeLessThan(short[0].measurements![1]);
  });
});

describe("cells", () => {
  it("writes a chart row as the builder shows it", () => {
    expect(measurementCells(pack.measurements[0], pack.sizes)).toEqual(["A  Bust, 2.5 below armhole", "83", "88", "93", "98", "1"]);
    // A size not measured yet is a blank cell, never 0.
    const sparse: Measurement = { code: "F", name: "Neck", values: { M: 38.5 }, tolerance: 0.5 };
    expect(measurementCells(sparse, pack.sizes)).toEqual(["F  Neck", "", "", "38.5", "", "0.5"]);
  });

  it("prints a bracketed placeholder quantity blank", () => {
    expect(bomCells({ item: "Thread", details: "Cotton, tex 40", qty: "[qty]" })).toEqual(["Thread", "Cotton, tex 40", ""]);
    expect(bomColumns(400).map((column) => column.label)).toEqual(["Item", "Details", "Qty per garment"]);
  });

  it("leaves out rows with nothing in them", () => {
    const empty: BomLine = { item: "", details: " ", qty: "[qty]" };
    expect(printableBom([empty, ...pack.bom])).toHaveLength(4);
    const unnamed: Measurement = { code: "G", name: " ", values: {}, tolerance: 1 };
    expect(printableMeasurements([unnamed, ...pack.measurements])).toHaveLength(5);
    // A starter point with a name but no values stays: a chart to fill in.
    expect(printableMeasurements([{ code: "A", name: "Bust", values: {}, tolerance: 1 }])).toHaveLength(1);
  });
});

describe("planTechPackPages", () => {
  it("fits Monsoon's look on one page: flats, chart and bill of materials", () => {
    expect(planTechPackPages(pack.measurements, pack.bom, pack.sizes, pack.sample_size)).toEqual([
      { flats: true, measurements: [0, 5], bom: [0, 4] },
    ]);
  });

  it("continues a long chart on full-width pages, and the bill of materials after it", () => {
    const measurements = Array.from({ length: 50 }, (_, index) => measurement(index));
    const pages = planTechPackPages(measurements, pack.bom, pack.sizes, pack.sample_size);
    expect(pages[0].flats).toBe(true);
    expect(pages.slice(1).every((page) => !page.flats)).toBe(true);
    // Every row once, in order, across the pages.
    const ranges = pages.flatMap((page) => (page.measurements ? [page.measurements] : []));
    expect(ranges[0][0]).toBe(0);
    ranges.slice(1).forEach((range, index) => expect(range[0]).toBe(ranges[index][1]));
    expect(ranges.at(-1)?.[1]).toBe(50);
    expect(pages.flatMap((page) => (page.bom ? [page.bom] : []))).toEqual([[0, 4]]);
  });

  it("starts the bill of materials on a new page rather than leave only its header", () => {
    // Enough rows to all but fill the first page's column.
    const measurements = Array.from({ length: 15 }, (_, index) => measurement(index));
    const pages = planTechPackPages(measurements, pack.bom, pack.sizes, pack.sample_size);
    expect(pages[0]).toMatchObject({ flats: true, measurements: [0, 15], bom: null });
    expect(pages[1]).toMatchObject({ flats: false, measurements: null, bom: [0, 4] });
  });

  it("gives long details more height", () => {
    const long: BomLine = { item: "Shell fabric", details: "Khadi ".repeat(40).trim(), qty: "2.8 m" };
    const many = Array.from({ length: 30 }, () => long);
    const pages = planTechPackPages([], many, pack.sizes, pack.sample_size);
    expect(pages.length).toBeGreaterThan(2);
    expect(TP_CONTENT.height).toBeGreaterThan(380);
  });

  it("is the flats alone for an empty pack", () => {
    expect(planTechPackPages([], [], pack.sizes, pack.sample_size)).toEqual([{ flats: true, measurements: null, bom: null }]);
  });
});

describe("packDate", () => {
  it("writes the day the pack was saved, in the Studio's zone", () => {
    expect(packDate("2026-09-28T22:10:00+05:30")).toBe("Sep 28, 2026");
    // Late evening in India is the next day there, whatever the server's zone.
    expect(packDate("2026-09-28T20:00:00Z")).toBe("Sep 29, 2026");
    expect(packDate("not a date")).toBe("");
  });
});
