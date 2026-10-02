import { describe, expect, it } from "vitest";
import { summarizeChecks } from "@/lib/preflight";
import {
  coverCrop,
  fileChecks,
  SHEET_DPI,
  SHEET_MAX_COLORWAYS,
  SHEET_PAGE,
  sheetChecks,
  sheetLayout,
  type Box,
} from "./sheet-layout";

// The colorway sheet's layout: A3 landscape at the preset's 300 DPI, every colorway inside
// the margin, nothing overlapping, and the paper checks it runs.

const inside = (box: Box, margin: number) =>
  box.x >= margin - 1e-9 &&
  box.y >= margin - 1e-9 &&
  box.x + box.width <= SHEET_PAGE.widthMm - margin + 1e-9 &&
  box.y + box.height <= SHEET_PAGE.heightMm - margin + 1e-9;

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("sheetLayout", () => {
  it("is the colorway sheet preset: A3 landscape at 300 DPI", () => {
    expect(SHEET_PAGE).toEqual({ widthMm: 420, heightMm: 297 });
    expect(SHEET_DPI).toBe(300);
  });

  it.each([
    [1, 2],
    [4, 6],
    [8, 6],
    [9, 4],
    [12, 16],
  ])("lays %i colorways of %i colors inside the margin without overlaps", (count, colors) => {
    const layout = sheetLayout(count, colors);
    expect(layout.cells).toHaveLength(count);
    for (const cell of layout.cells) {
      expect(inside(cell.box, layout.margin)).toBe(true);
      expect(cell.image.height).toBeGreaterThanOrEqual(20);
      expect(cell.colors).toHaveLength(colors);
      // The last color line ends inside its cell.
      const last = Math.max(...cell.colors.map((slot) => slot.y));
      expect(last + layout.chip).toBeLessThanOrEqual(cell.box.y + cell.box.height + 1e-9);
    }
    for (let i = 0; i < layout.cells.length; i += 1) {
      for (let j = i + 1; j < layout.cells.length; j += 1) expect(overlaps(layout.cells[i].box, layout.cells[j].box)).toBe(false);
    }
    expect(layout.cells[0].box.y).toBeGreaterThan(layout.ruleY);
  });

  it("holds twelve colorways at most, and at least one", () => {
    expect(sheetLayout(20, 6).cells).toHaveLength(SHEET_MAX_COLORWAYS);
    expect(sheetLayout(0, 6).cells).toHaveLength(1);
  });

  it("lists up to five colors in one column and more in two", () => {
    const five = sheetLayout(4, 5).cells[0].colors;
    expect(new Set(five.map((slot) => slot.x)).size).toBe(1);
    const six = sheetLayout(4, 6).cells[0].colors;
    expect(new Set(six.map((slot) => slot.x)).size).toBe(2);
  });
});

describe("sheetChecks", () => {
  it("passes a sheet of large pictures: the page, no bleed needed, every picture at 300 DPI", () => {
    const layout = sheetLayout(8, 6);
    const checks = sheetChecks(
      layout,
      Array.from({ length: 8 }, (_, i) => ({
        label: `Colorway ${i + 1}`,
        widthPx: 2400,
        heightPx: 2400,
      })),
    );
    expect(checks.map((check) => [check.id, check.status])).toEqual([
      ["page_size", "pass"],
      ["bleed", "pass"],
      ["image_resolution", "pass"],
    ]);
    expect(summarizeChecks(checks).short).toBe("Ready to print");
  });

  it("warns when a picture is too small for its place, by name", () => {
    const layout = sheetLayout(4, 6);
    const checks = sheetChecks(layout, [
      { label: "Original", widthPx: 2400, heightPx: 2400 },
      { label: "Laterite", widthPx: 300, heightPx: 400 },
    ]);
    const resolution = checks.find((check) => check.id === "image_resolution")!;
    expect(resolution.status).toBe("warning");
    expect(resolution.message).toContain("Laterite");
    expect(summarizeChecks(checks).blocksExport).toBe(false);
  });

  it("measures the cropped part of a picture", () => {
    expect(coverCrop(800, 1000, { width: 100, height: 50 })).toEqual({
      width: 800,
      height: 400,
    });
    expect(coverCrop(1000, 500, { width: 50, height: 50 })).toEqual({
      width: 500,
      height: 500,
    });
  });

  it("checks a single PNG's format and color mode", () => {
    const [format, mode] = fileChecks();
    expect(format).toMatchObject({ id: "file_format", status: "pass" });
    expect(mode.id).toBe("color_mode");
  });
});
