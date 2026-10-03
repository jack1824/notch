import { describe, expect, it } from "vitest";
import { buildHandoffMessage } from "@/lib/print";
import {
  fabricDefaults,
  fabricExport,
  fabricHandoffSpec,
  NEW_DETAILS,
  paperDefaults,
  paperHandoffSpec,
  presetMeta,
  printFileName,
  withFabricWidth,
} from "./settings";

// Print Studio's settings: a file's starting size, the file the fabric export makes, the
// prefilled messages and the file names.

const halfDropTile = {
  width: 3307,
  height: 3308,
  repeat: {
    id: "r1",
    label: "Half-drop, 28 x 28 cm",
    layout: "half_drop" as const,
    offsetXPct: 0,
    offsetYPct: 50,
    tileWidthCm: 28,
    tileHeightCm: 28,
    dpi: 300,
    fabricWidthCm: 112,
  },
};

describe("fabricDefaults", () => {
  it("keeps a Repeat Maker tile's size, layout and fabric", () => {
    expect(fabricDefaults(halfDropTile)).toMatchObject({
      tileWidthCm: 28,
      tileHeightCm: 28,
      layout: "half_drop",
      fabricWidthCm: 112,
      dpi: 300,
    });
  });

  it("starts any other file at its own size at 300 DPI, repeated straight, so its pixels go out unchanged", () => {
    const settings = fabricDefaults({ width: 1200, height: 1500, repeat: null });
    // 1200 x 1500 px is 10.16 x 12.7 cm at 300 DPI.
    expect(settings.tileWidthCm).toBeCloseTo(10.16, 10);
    expect(settings.tileHeightCm).toBeCloseTo(12.7, 10);
    expect(fabricExport(settings)).toMatchObject({ widthPx: 1200, heightPx: 1500, block: false });
    for (const [width, height] of [
      [1193, 1491],
      [3307, 3308],
      [4961, 7016],
      [1, 1],
    ]) {
      expect(fabricExport(fabricDefaults({ width, height, repeat: null }))).toMatchObject({ widthPx: width, heightPx: height });
    }
    expect(settings).toMatchObject({
      layout: "straight",
      fabricWidthCm: 112,
      format: "png",
      method: "digital",
    });
  });

  it("keeps the file's shape when the width changes", () => {
    const settings = withFabricWidth(fabricDefaults({ width: 1200, height: 1500, repeat: null }), 28);
    expect(settings.tileHeightCm).toBeCloseTo(35);
  });
});

describe("fabricExport and the message", () => {
  it("sends a half-drop as a straight block of two tiles, said as such in the message", () => {
    const settings = fabricDefaults(halfDropTile);
    const file = fabricExport(settings);
    expect(file).toMatchObject({ block: true, widthPx: 6614, heightPx: 3308, widthCm: 56, heightCm: 28 });
    const message = buildHandoffMessage(
      fabricHandoffSpec(settings, { ...NEW_DETAILS, fabric: "cotton khadi" }, "Aditi Rao", null),
    );
    expect(message).toBe(
      "Hi, I would like 1 m digitally printed on cotton khadi, 44 inch width. Tile 56 x 28 cm (28 x 28 cm tiles in a half-drop, set out to repeat straight), repeat file attached (PNG, 300 DPI, RGB). Name: Aditi Rao.",
    );
  });

  it("leaves the fabric a placeholder until the student names it", () => {
    const settings = {
      ...fabricDefaults({ width: 3307, height: 3307, repeat: null }),
      method: "screen" as const,
      format: "tiff" as const,
    };
    const message = buildHandoffMessage(fabricHandoffSpec(settings, NEW_DETAILS, "Aditi Rao", 5));
    expect(message).toBe(
      "Hi, I would like 1 m screen printed in 5 colors on [fabric], 44 inch width. Tile 28 x 28 cm, repeat file attached (TIFF, 300 DPI, RGB). Name: Aditi Rao.",
    );
  });
});

describe("paper", () => {
  it("opens boards landscape on the board layout, and A2 portrait", () => {
    expect(paperDefaults("a3_jury_board")).toEqual({ layout: "board", orientation: "landscape", bleedMm: 0, caption: true });
    expect(paperDefaults("a2_display_board")).toMatchObject({ layout: "board", orientation: "portrait" });
    expect(paperDefaults("spec_sheet")).toMatchObject({ layout: "margins", orientation: "portrait" });
  });

  it("writes the mockup's paper message", () => {
    const message = buildHandoffMessage(
      paperHandoffSpec("a3_jury_board", paperDefaults("a3_jury_board"), NEW_DETAILS, "Aditi Rao"),
    );
    expect(message).toBe(
      "Hi, please print 1 copy of the attached A3 board on 250 gsm matte, landscape, trimmed to size. PDF with fonts embedded. Name: Aditi Rao.",
    );
    const bled = paperHandoffSpec(
      "a3_jury_board",
      { ...paperDefaults("a3_jury_board"), bleedMm: 3 },
      { ...NEW_DETAILS, copies: 2 },
      "Aditi Rao",
    );
    expect(buildHandoffMessage(bled)).toContain(
      "print 2 copies of the attached A3 board on 250 gsm matte, landscape, with 3 mm bleed",
    );
  });
});

describe("names", () => {
  it("says what is printed, honestly for the A4 portfolio", () => {
    expect(presetMeta("a4_portfolio")).toBe("A4 landscape, PDF");
    expect(presetMeta("a3_jury_board")).toBe("420 x 297 mm, PDF");
  });

  it("names files by preset, picture and size", () => {
    const file = fabricExport(fabricDefaults(halfDropTile));
    expect(printFileName("fabric_sample", "Test checker A, teal", "png", file, 300)).toBe(
      "fabric-sample-test-checker-a-teal-56x28cm-300dpi.png",
    );
    expect(printFileName("a3_jury_board", "Monsoon, reworked in khadi", "pdf")).toBe(
      "a3-jury-board-monsoon-reworked-in-khadi.pdf",
    );
  });
});
