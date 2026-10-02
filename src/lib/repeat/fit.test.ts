import { describe, expect, it } from "vitest";
import {
  FABRIC_WIDTHS,
  fabricFit,
  fabricWidthLabel,
  fittingTileWidths,
  formatTilesAcross,
  standardWidth,
} from "./fit";

describe("fabricFit", () => {
  it("reproduces the mockup on 44 inch fabric: 28 cm fits, 32 cm leaves 16 cm, 37.3 cm fits", () => {
    // RepeatMaker.dc.html:134-144.
    expect(fabricFit(112, 28)).toMatchObject({ fits: true, kind: "exact", fullTiles: 4, partialCm: 0, suggestions: [] });

    const fit32 = fabricFit(112, 32)!;
    expect(fit32).toMatchObject({ fits: false, kind: "partial", fullTiles: 3, tilesAcross: 3.5, partialCm: 16 });
    expect(fit32.suggestions).toEqual([28, 37.3]);

    const fit373 = fabricFit(112, 37.3)!;
    expect(fit373).toMatchObject({ fits: true, kind: "leftover", fullTiles: 3 });
    expect(fit373.partialCm).toBeCloseTo(0.1, 6);
  });

  it("does not let float noise turn a whole fit into a full-tile leftover", () => {
    expect(fabricFit(112, 112 / 3)).toMatchObject({ kind: "exact", fullTiles: 3, partialCm: 0 });
    expect(fabricFit(91, 91 / 7)).toMatchObject({ kind: "exact", fullTiles: 7 });
  });

  it("warns only on a partial tile larger than 2% of the width (the plan's rule): exactly 2% fits", () => {
    // 100 cm with 49 cm tiles leaves 2 cm, exactly 2%.
    expect(fabricFit(100, 49)).toMatchObject({ fits: true, kind: "leftover", partialCm: 2 });
    expect(fabricFit(100, 49.5)).toMatchObject({ fits: true, kind: "leftover", partialCm: 1 });
    expect(fabricFit(100, 48.9)).toMatchObject({ fits: false, kind: "partial" });
    // 2% of 112 is 2.24 (2.2400000000000002 in floating point): 3 tiles of 36.586... leave exactly that.
    expect(fabricFit(112, (112 - 2.24) / 3)).toMatchObject({ fits: true, kind: "leftover" });
  });

  it("warns when the last tile falls just short of a whole one, unlike the mockup", () => {
    // The mockup fits a last tile short by under 2% (RepeatMaker.dc.html:137). The plan does
    // not: 28.3 cm leaves a 27.1 cm partial tile, 24% of the width.
    const fit = fabricFit(112, 28.3)!;
    expect(fit).toMatchObject({ fits: false, kind: "partial", fullTiles: 3 });
    expect(fit.partialCm).toBeCloseTo(27.1, 6);
    expect(fit.suggestions).toEqual([28, 37.3]);
    expect(fabricFit(112, 28.5)).toMatchObject({ fits: false, kind: "partial" });
    // A tile a centimetre wider than the fabric is a partial tile too.
    expect(fabricFit(112, 113)).toMatchObject({ fits: false, fullTiles: 0, suggestions: [112, 56] });
  });

  it("handles a tile wider than the fabric", () => {
    expect(fabricFit(112, 120)).toMatchObject({ fits: false, fullTiles: 0, suggestions: [112, 56] });
  });

  it("handles one tile, tiny tiles and the standard widths", () => {
    expect(fabricFit(112, 112)).toMatchObject({ fits: true, kind: "exact", fullTiles: 1 });
    expect(fabricFit(152, 0.5)).toMatchObject({ fits: true, fullTiles: 304 });
    for (const width of FABRIC_WIDTHS) expect(fabricFit(width.cm, width.cm / 4)?.fits).toBe(true);
  });

  it("returns null without two positive widths", () => {
    expect(fabricFit(0, 28)).toBeNull();
    expect(fabricFit(112, 0)).toBeNull();
    expect(fabricFit(112, -3)).toBeNull();
    expect(fabricFit(Number.NaN, 28)).toBeNull();
    expect(fabricFit(112, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("fittingTileWidths", () => {
  it("suggests the nearest whole fits, nearest first, rounded so they still fit", () => {
    expect(fittingTileWidths(112, 32)).toEqual([28, 37.3]);
    expect(fittingTileWidths(112, 36)).toEqual([37.3, 28]);
    // 147 / 4 is 36.75: rounding up to 36.8 would overshoot the fabric by 2 mm, so it rounds down.
    expect(fittingTileWidths(147, 40)).toEqual([36.7, 49]);
    // Tiny tiles round to 0.01 cm when 0.1 cm would add up to a cut-off.
    for (const width of fittingTileWidths(152, 1.37)) expect(fabricFit(152, width)?.fits).toBe(true);
    // Every suggestion fits, for every standard width and tile from 5 to 120 cm.
    for (const fabric of FABRIC_WIDTHS) {
      for (let tenths = 50; tenths <= 1200; tenths += 7) {
        for (const width of fittingTileWidths(fabric.cm, tenths / 10)) {
          expect(fabricFit(fabric.cm, width)?.fits, `${fabric.cm} cm, ${tenths / 10} cm tile, suggested ${width}`).toBe(true);
        }
      }
    }
  });
});

describe("labels", () => {
  it("names standard widths in inches and custom ones in cm", () => {
    expect(FABRIC_WIDTHS.map((width) => `${width.label}, ${width.cm} cm`)).toEqual([
      "36 inch, 91 cm",
      "44 inch, 112 cm",
      "58 inch, 147 cm",
      "60 inch, 152 cm",
    ]);
    expect(fabricWidthLabel(112)).toBe("44 inch");
    expect(fabricWidthLabel(111.76)).toBe("44 inch");
    expect(fabricWidthLabel(120)).toBe("120 cm");
    expect(standardWidth(150)).toBeUndefined();
  });

  it("formats tiles across with one decimal, two when one would read as whole", () => {
    expect(formatTilesAcross(3.5)).toBe("3.5");
    expect(formatTilesAcross(1.96)).toBe("1.96");
    expect(formatTilesAcross(2.04)).toBe("2.04");
    expect(formatTilesAcross(4)).toBe("4.0");
  });
});
