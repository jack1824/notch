import { describe, expect, it } from "vitest";
import {
  checkBleed,
  checkFonts,
  checkImageResolution,
  checkPageSize,
  paperPreflight,
  placedDpi,
  type PaperPreflightInput,
} from "./paper";
import { summarizeChecks } from "./summary";

/** The PrintStudio mockup's paper state (PrintStudio.dc.html:103-108): an A3 board, photo to the edge, one soft mood image. */
const MOCKUP_BOARD: PaperPreflightInput = {
  preset: "a3_jury_board",
  page: { widthMm: 420, heightMm: 297 },
  contentTouchesEdge: true,
  // 180 DPI: 1417 px across 200 mm.
  images: [
    { label: "Mood image 1", widthPx: 3000, heightPx: 2000, placedWidthMm: 200, placedHeightMm: 133 },
    { widthPx: 1417, heightPx: 945, placedWidthMm: 200, placedHeightMm: 133 },
  ],
  fonts: [
    { name: "Instrument Serif", embedded: true },
    { name: "Hanken Grotesk", embedded: true },
  ],
};

describe("paperPreflight: the mockup", () => {
  it("reproduces the PrintStudio paper checks, with bleed as a warning per the plan", () => {
    const checks = paperPreflight(MOCKUP_BOARD);
    expect(checks.map((c) => [c.id, c.status])).toEqual([
      ["page_size", "pass"],
      ["bleed", "warning"],
      ["image_resolution", "warning"],
      ["fonts", "pass"],
    ]);
    expect(checks.map((c) => `${c.title}: ${c.message}`)).toEqual([
      "Page size: A3 landscape, matches the preset.",
      "Bleed: The artwork touches the edge but there is no bleed. The shop may trim a white line into it.",
      "Image resolution: One image is 180 DPI at this size. It will look soft up close; use the original photo if you have it.",
      "Fonts: Embedded in the PDF.",
    ]);
    expect(checks[1].fix).toEqual({ id: "add_bleed", label: "Add 3 mm bleed for me", value: 3 });
    // The mockup's summary: "2 things to fix" (PrintStudio.dc.html:112).
    expect(summarizeChecks(checks)).toMatchObject({ short: "2 things to fix", label: "2 things to fix: 2 warnings", blocksExport: false });
  });

  it("passes the same board once the bleed is added and the photo replaced", () => {
    const fixed = paperPreflight({
      ...MOCKUP_BOARD,
      page: { widthMm: 426, heightMm: 303 },
      bleedMm: 3,
      images: [MOCKUP_BOARD.images[0]],
    });
    expect(fixed.map((c) => c.status)).toEqual(["pass", "pass", "pass", "pass"]);
    expect(fixed[1].message).toBe("3 mm bleed on every side.");
    expect(summarizeChecks(fixed).label).toBe("Ready to print");
  });
});

describe("checkPageSize", () => {
  it("accepts the preset's sheet in either orientation, within 1 mm (PDF points)", () => {
    // A4 from a PDF: 595.28 x 841.89 pt.
    const pt = 25.4 / 72;
    expect(checkPageSize({ preset: "tech_pack", page: { widthMm: 595.28 * pt, heightMm: 841.89 * pt } })).toMatchObject({
      status: "pass",
      message: "A4 portrait, matches the preset.",
    });
    expect(checkPageSize({ preset: "a3_jury_board", page: { widthMm: 297, heightMm: 420 } }).message).toBe(
      "A3 portrait, matches the preset.",
    );
  });

  it("fails another size, naming both", () => {
    expect(checkPageSize({ preset: "a3_jury_board", page: { widthMm: 210, heightMm: 297 } })).toMatchObject({
      status: "error",
      message: "The page is 210 x 297 mm (A4), but an A3 jury board is 420 x 297 mm. Export it again at A3 size.",
    });
    expect(checkPageSize({ preset: "spec_sheet", page: { widthMm: 216, heightMm: 279 } }).message).toBe(
      "The page is 216 x 279 mm, but a spec sheet is 210 x 297 mm. Export it again at A4 size.",
    );
  });

  it("measures the trim inside the bleed", () => {
    expect(checkPageSize({ preset: "a2_display_board", page: { widthMm: 426, heightMm: 600 }, bleedMm: 3 }).status).toBe("pass");
    // Bleed declared, but the page was not enlarged: it trims short.
    expect(checkPageSize({ preset: "a3_jury_board", page: { widthMm: 420, heightMm: 297 }, bleedMm: 3 }).message).toBe(
      "The page trims to 414 x 291 mm, but an A3 jury board is 420 x 297 mm. Export it again at A3 size.",
    );
    expect(
      checkPageSize({ preset: "a4_portfolio", page: { widthMm: 300, heightMm: 216 }, bleedMm: { top: 3, bottom: 3, left: 3, right: 0 } })
        .status,
    ).toBe("pass");
  });

  it("refuses the fabric preset, which has no page", () => {
    expect(() => checkPageSize({ preset: "fabric_sample", page: { widthMm: 280, heightMm: 280 } })).toThrow(/fabric/);
  });
});

describe("checkBleed", () => {
  it("needs no bleed when nothing touches the edge", () => {
    expect(checkBleed({ contentTouchesEdge: false })).toMatchObject({ status: "pass" });
  });

  it("warns on too little bleed, per side", () => {
    expect(checkBleed({ contentTouchesEdge: true, bleedMm: 1 })).toMatchObject({
      status: "warning",
      message: "The bleed is 1 mm, and print shops need 3 mm. The shop may trim a white line into the artwork.",
    });
    expect(checkBleed({ contentTouchesEdge: true, bleedMm: { top: 3, right: 3, bottom: 3, left: 0 } }).status).toBe("warning");
    expect(checkBleed({ contentTouchesEdge: true, bleedMm: 5 }).message).toBe("5 mm bleed on every side.");
  });
});

describe("checkImageResolution", () => {
  const image = (dpi: number, label?: string) => ({ label, widthPx: dpi * 4, heightPx: dpi * 3, placedWidthMm: 101.6, placedHeightMm: 76.2 });

  it("passes at 300, notes 200 to 299 and warns under 200", () => {
    expect(placedDpi(image(300))).toBe(300);
    expect(checkImageResolution([image(300), image(450)])).toMatchObject({ status: "pass", message: "Every image is 300 DPI or more at its size." });
    expect(checkImageResolution([image(250, "Mood image 2")])).toMatchObject({
      status: "info",
      message: "Mood image 2 is 250 DPI at this size. Fine at arm's length; use the original if you want it sharp up close.",
    });
    expect(checkImageResolution([image(199), image(150), image(280)])).toMatchObject({
      status: "warning",
      message: "2 images are under 200 DPI at their size, the lowest 150 DPI. They will look soft up close; use the original photos if you have them.",
    });
    expect(checkImageResolution([image(220), image(260)]).message).toBe(
      "2 images are under 300 DPI at their size, the lowest 220 DPI. Fine at arm's length; use the originals if you want them sharp up close.",
    );
  });

  it("handles no images, hidden images and broken sizes", () => {
    expect(checkImageResolution([])).toMatchObject({ status: "pass", message: "No images on the page." });
    expect(checkImageResolution([{ widthPx: 10, heightPx: 10, placedWidthMm: 0, placedHeightMm: 0 }]).message).toBe("No images on the page.");
    expect(checkImageResolution([{ widthPx: 0, heightPx: 0, placedWidthMm: 50, placedHeightMm: 50 }]).status).toBe("warning");
  });
});

describe("checkFonts", () => {
  it("errors on fonts that are not embedded, naming them once", () => {
    expect(checkFonts([])).toMatchObject({ status: "pass" });
    expect(checkFonts([{ name: "Hanken Grotesk", embedded: false }])).toMatchObject({
      status: "error",
      message: "Hanken Grotesk is not embedded. Export the PDF again with fonts embedded, or the shop may print it in another typeface.",
    });
    expect(
      checkFonts([
        { name: "A", embedded: false },
        { name: "B", embedded: false },
        { name: "A", embedded: false },
      ]).message,
    ).toBe("2 fonts are not embedded: A, B. Export the PDF again with fonts embedded, or the shop may print them in another typeface.");
  });
});
