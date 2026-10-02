import { describe, expect, it } from "vitest";
import {
  checkSetFor,
  EXPORT_PRESETS,
  isPresetId,
  partnerTypeFor,
  presetById,
  presetExportSize,
  presetPage,
} from "./presets";
import {
  effectiveDpiMm,
  formatPageSize,
  matchPaperSize,
  mmToPx,
  orientationOf,
  pageSize,
  pagePixels,
  pxToMm,
  sameSheet,
  withBleed,
} from "./sizes";

describe("export presets", () => {
  it("lists the plan's seven presets with the data model's ids, in the mockup's order", () => {
    expect(EXPORT_PRESETS.map((p) => p.id)).toEqual([
      "fabric_sample",
      "a3_jury_board",
      "a2_display_board",
      "a4_portfolio",
      "colorway_sheet",
      "tech_pack",
      "spec_sheet",
    ]);
  });

  it("keeps the mockup's labels and second lines (PrintStudio.dc.html:95), with the A3 board landscape", () => {
    expect(EXPORT_PRESETS.map((p) => [p.label, p.meta])).toEqual([
      ["Fabric sample", "Seamless tile, real size"],
      ["A3 jury board", "420 x 297 mm, PDF"],
      ["A2 display board", "420 x 594 mm, PDF"],
      ["A4 portfolio", "Full project, PDF"],
      ["Colorway sheet", "A3, with color names"],
      ["Tech pack", "A4, PDF"],
      ["Spec sheet", "A4, PDF"],
    ]);
  });

  it("runs fabric checks only for the fabric sample; the colorway sheet is paper", () => {
    expect(EXPORT_PRESETS.filter((p) => checkSetFor(p.id) === "fabric").map((p) => p.id)).toEqual(["fabric_sample"]);
    expect(checkSetFor("colorway_sheet")).toBe("paper");
    expect(partnerTypeFor("fabric_sample")).toBe("textile");
    expect(partnerTypeFor("tech_pack")).toBe("paper");
  });

  it("exports at 300 DPI, PNG and TIFF for fabric and PDF for paper", () => {
    for (const preset of EXPORT_PRESETS) {
      expect(preset.dpi).toBe(300);
      expect(preset.formats).toEqual(preset.medium === "fabric" ? ["png", "tiff"] : ["pdf"]);
    }
  });

  it("gives each paper preset its sheet, and the meta lines match it", () => {
    expect(presetPage("fabric_sample")).toBeNull();
    expect(presetPage("a3_jury_board")).toEqual({ widthMm: 420, heightMm: 297 });
    expect(presetPage("a2_display_board")).toEqual({ widthMm: 420, heightMm: 594 });
    expect(presetPage("tech_pack")).toEqual({ widthMm: 210, heightMm: 297 });
    for (const preset of EXPORT_PRESETS.filter((p) => p.page)) {
      const sheet = presetPage(preset.id)!;
      expect(matchPaperSize(sheet)?.name).toBe(preset.page!.size);
      // A size in the second line is the page itself, in its orientation, as the page check names it.
      const mm = preset.meta.match(/^\d+ x \d+ mm/);
      if (mm) expect(mm[0]).toBe(formatPageSize(sheet));
    }
  });

  it("works out export sizes with bleed, in pixels at 300 DPI", () => {
    expect(presetExportSize("a3_jury_board")).toEqual({
      trim: { widthMm: 420, heightMm: 297 },
      page: { widthMm: 426, heightMm: 303 },
      trimPx: { widthPx: 4961, heightPx: 3508 },
      pagePx: { widthPx: 5031, heightPx: 3579 },
    });
    expect(presetExportSize("tech_pack")?.page).toEqual({ widthMm: 210, heightMm: 297 });
    expect(presetExportSize("fabric_sample")).toBeNull();
  });

  it("finds presets by id and refuses unknown ones", () => {
    expect(presetById("a4_portfolio").label).toBe("A4 portfolio");
    expect(isPresetId("a3_jury_board")).toBe(true);
    expect(isPresetId("a1_poster")).toBe(false);
    expect(() => presetById("a1_poster" as never)).toThrow(/Unknown/);
  });
});

describe("paper sizes", () => {
  it("turns sizes and orientations around", () => {
    expect(pageSize("A3", "landscape")).toEqual({ widthMm: 420, heightMm: 297 });
    expect(pageSize("A4", "portrait")).toEqual({ widthMm: 210, heightMm: 297 });
    expect(orientationOf({ widthMm: 297, heightMm: 210 })).toBe("landscape");
    expect(orientationOf({ widthMm: 200, heightMm: 200 })).toBe("portrait");
  });

  it("matches PDF page sizes within a millimetre", () => {
    const pt = 25.4 / 72;
    expect(matchPaperSize({ widthMm: 841.89 * pt, heightMm: 595.28 * pt })).toEqual({ name: "A4", orientation: "landscape" });
    expect(matchPaperSize({ widthMm: 1191 * pt, heightMm: 842 * pt })).toEqual({ name: "A3", orientation: "landscape" });
    expect(matchPaperSize({ widthMm: 216, heightMm: 279 })).toBeNull();
    expect(matchPaperSize({ widthMm: 422, heightMm: 594 })).toBeNull();
  });

  it("treats both orientations of a sheet as the same sheet", () => {
    expect(sameSheet({ widthMm: 420, heightMm: 297 }, { widthMm: 297, heightMm: 420 })).toBe(true);
    expect(sameSheet({ widthMm: 297.6, heightMm: 420 }, pageSize("A3", "portrait"))).toBe(true);
    expect(sameSheet({ widthMm: 297, heightMm: 420 }, pageSize("A4", "portrait"))).toBe(false);
  });

  it("converts mm and pixels, adds bleed and formats sizes", () => {
    expect(mmToPx(297, 300)).toBe(3508);
    expect(pxToMm(3508, 300)).toBeCloseTo(297.01, 2);
    expect(Math.round(effectiveDpiMm(1417, 200))).toBe(180);
    expect(effectiveDpiMm(0, 100)).toBe(0);
    expect(withBleed({ widthMm: 297, heightMm: 420 }, 3)).toEqual({ widthMm: 303, heightMm: 426 });
    expect(pagePixels({ widthMm: 210, heightMm: 297 }, 150)).toEqual({ widthPx: 1240, heightPx: 1754 });
    expect(formatPageSize({ widthMm: 297, heightMm: 420 })).toBe("297 x 420 mm");
    expect(formatPageSize({ widthMm: 215.9, heightMm: 279.4 })).toBe("215.9 x 279.4 mm");
  });
});
