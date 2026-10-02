import { describe, expect, it } from "vitest";
import { paperPreflight, summarizeChecks } from "@/lib/preflight";
import { defaultPaperLayout, pixelsNeeded, sheetLayout, sheetPreflightInput, sheetTrim, type SheetInput } from "./paper-layout";

// The paper sheet: where the picture and the text go for each layout, and the paper checks it
// feeds. The mockup's A3 board (PrintStudio.dc.html:56-64) is the reference for the board.

const photo = { widthPx: 3000, heightPx: 4000, label: "Look 3, the rain dress" };

function run(input: SheetInput) {
  const layout = sheetLayout(input);
  return { layout, checks: paperPreflight(sheetPreflightInput(input, layout)) };
}

describe("sheetTrim and defaults", () => {
  it("turns the sheet as asked and opens boards on the board layout", () => {
    expect(sheetTrim("a3_jury_board", "landscape")).toEqual({ widthMm: 420, heightMm: 297 });
    expect(sheetTrim("a3_jury_board", "portrait")).toEqual({ widthMm: 297, heightMm: 420 });
    expect(() => sheetTrim("fabric_sample", "portrait")).toThrow(/fabric/);
    expect(defaultPaperLayout("a2_display_board")).toBe("board");
    expect(defaultPaperLayout("tech_pack")).toBe("margins");
    expect(defaultPaperLayout("colorway_sheet")).toBe("swatches");
  });
});

describe("sheetLayout", () => {
  it("lays the A3 board out as the mockup: a 24 px margin, the picture on the left half", () => {
    const { layout, checks } = run({
      preset: "a3_jury_board",
      orientation: "landscape",
      layout: "board",
      bleedMm: 0,
      picture: photo,
      caption: true,
    });
    // 24 / 424 of the short side, 16.8 mm on A3.
    expect(layout.pictureBox?.x).toBeCloseTo(16.81, 1);
    expect(layout.pictureBox!.x + layout.pictureBox!.width).toBeLessThan(210);
    expect(layout.titleBox!.x).toBeGreaterThan(210);
    expect(layout.paletteBoxes).toHaveLength(4);
    expect(layout.contentTouchesEdge).toBe(false);
    expect(checks.map((check) => [check.id, check.status])).toEqual([
      ["page_size", "pass"],
      ["bleed", "pass"],
      ["image_resolution", "pass"],
      ["fonts", "pass"],
    ]);
    expect(checks[0].message).toBe("A3 landscape, matches the preset.");
  });

  it("fills the page with the picture, which then needs bleed; 3 mm of bleed clears it", () => {
    const bare = run({
      preset: "a3_jury_board",
      orientation: "landscape",
      layout: "full",
      bleedMm: 0,
      picture: photo,
      caption: false,
    });
    expect(bare.layout.contentTouchesEdge).toBe(true);
    const bleed = bare.checks.find((check) => check.id === "bleed")!;
    expect(bleed.status).toBe("warning");
    expect(bleed.fix).toEqual({ id: "add_bleed", label: "Add 3 mm bleed for me", value: 3 });
    expect(bare.checks.find((check) => check.id === "fonts")?.message).toBe("No text, so there are no fonts to embed.");

    // Filling 426 mm across at 300 DPI takes about 5,000 px; a 3,000 px photo is soft there.
    expect(bare.checks.find((check) => check.id === "image_resolution")?.status).toBe("warning");
    const large = { widthPx: 6000, heightPx: 8000 };
    const fixed = run({
      preset: "a3_jury_board",
      orientation: "landscape",
      layout: "full",
      bleedMm: 3,
      picture: large,
      caption: false,
    });
    expect(fixed.layout.page).toEqual({ widthMm: 426, heightMm: 303 });
    expect(fixed.checks.map((check) => check.status)).toEqual(["pass", "pass", "pass", "pass"]);
    expect(fixed.checks[0].message).toBe("A3 landscape, matches the preset.");
  });

  it("rates the picture at its drawn size: a small photo on an A2 page warns", () => {
    const small = { widthPx: 1200, heightPx: 900, label: "Moodboard photo" };
    const { checks } = run({
      preset: "a2_display_board",
      orientation: "portrait",
      layout: "margins",
      bleedMm: 0,
      picture: small,
      caption: true,
    });
    const resolution = checks.find((check) => check.id === "image_resolution")!;
    expect(resolution.status).toBe("warning");
    expect(resolution.message).toMatch(/^Moodboard photo is \d+ DPI at this size/);
    expect(summarizeChecks(checks).label).toBe("1 thing to fix: 1 warning");
  });

  it("keeps the whole picture inside the margins, with the caption under it", () => {
    const { layout } = run({
      preset: "tech_pack",
      orientation: "portrait",
      layout: "margins",
      bleedMm: 0,
      picture: photo,
      caption: true,
    });
    const rect = layout.imageRect!;
    expect(rect.x).toBeGreaterThanOrEqual(10.5 - 1e-9);
    expect(rect.width / rect.height).toBeCloseTo(3000 / 4000);
    expect(layout.captionBox!.y).toBeGreaterThan(layout.pictureBox!.y + layout.pictureBox!.height - 1e-9);
  });

  it("lists a colorway sheet's colors, each chip with its name and hex beside it, inside the margin", () => {
    const { layout, checks } = run({
      preset: "colorway_sheet",
      orientation: "landscape",
      layout: "swatches",
      bleedMm: 0,
      picture: { widthPx: 6000, heightPx: 6000 },
      caption: true,
      swatches: 6,
    });
    expect(layout.swatchRows).toHaveLength(6);
    expect(layout.paletteBoxes).toEqual([]);
    const text = layout.titleBox!;
    for (const [index, row] of layout.swatchRows.entries()) {
      expect(row.chip.x).toBeCloseTo(text.x);
      expect(row.chip.width).toBeCloseTo(row.chip.height);
      expect(row.name.x).toBeGreaterThan(row.chip.x + row.chip.width);
      expect(row.hex.y).toBeCloseTo(row.name.y + row.name.height);
      if (index > 0) expect(row.chip.y).toBeGreaterThan(layout.swatchRows[index - 1].chip.y + layout.swatchRows[index - 1].chip.height);
      // Inside the trim and its margin.
      expect(row.chip.y + row.chip.height).toBeLessThan(297 - 16.8 + 1e-6);
    }
    expect(layout.swatchTextSizeMm).toBeGreaterThan(3);
    expect(layout.contentTouchesEdge).toBe(false);
    // The hex codes are set in IBM Plex Mono, embedded like the other faces.
    expect(checks.find((check) => check.id === "fonts")?.status).toBe("pass");
    expect(checks.map((check) => check.status)).toEqual(["pass", "pass", "pass", "pass"]);
    // Twelve colors at most, on a portrait sheet too.
    const many = sheetLayout({
      preset: "colorway_sheet",
      orientation: "portrait",
      layout: "swatches",
      bleedMm: 0,
      picture: null,
      caption: true,
      swatches: 16,
    });
    expect(many.swatchRows).toHaveLength(12);
    const last = many.swatchRows[11];
    expect(last.chip.y + last.chip.height).toBeLessThan(420 - 16.8 + 1e-6);
  });

  it("asks for no more pixels than the picture has", () => {
    expect(pixelsNeeded({ x: 0, y: 0, width: 254, height: 100 }, { widthPx: 9000, heightPx: 3000 })).toBe(3000);
    expect(pixelsNeeded({ x: 0, y: 0, width: 254, height: 100 }, { widthPx: 1000, heightPx: 500 })).toBe(1000);
  });
});
