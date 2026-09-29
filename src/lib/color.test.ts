import { describe, expect, it } from "vitest";
import {
  accentFor,
  contrastRatio,
  hexToRgb,
  MIN_TEXT_CONTRAST,
  rgbToHex,
  strokeOn,
  WHITE,
} from "./color";

describe("hex conversion", () => {
  it("round-trips and normalizes case", () => {
    expect(hexToRgb("#8e3328")).toEqual([142, 51, 40]);
    expect(rgbToHex([142, 51, 40])).toBe("#8E3328");
    expect(hexToRgb("2E3A87")).toEqual([46, 58, 135]);
  });

  it("rejects malformed colors", () => {
    expect(() => hexToRgb("#fff")).toThrow();
    expect(() => hexToRgb("madder")).toThrow();
  });
});

describe("contrastRatio", () => {
  it("matches the WCAG extremes and known design-system pairs", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    // chalk on paper, from docs/DESIGN_SYSTEM.md
    expect(contrastRatio("#62656F", "#EFF0EB")).toBeCloseTo(5.08, 1);
    // white on dark-mode indigo: the reason on-indigo exists
    expect(contrastRatio(WHITE, "#9AA6F2")).toBeCloseTo(2.3, 1);
  });

  it("is symmetric", () => {
    expect(contrastRatio("#8E3328", "#FFFFFF")).toBe(contrastRatio("#FFFFFF", "#8E3328"));
  });
});

describe("accentFor", () => {
  it("keeps project colors that already pass against white", () => {
    // Aditi's project colors in the mockups
    for (const color of ["#8E3328", "#7A5C10", "#2E3A87", "#2F3B2C"]) {
      expect(accentFor(color)).toBe(color);
    }
  });

  it("darkens light colors in 15% steps until white text passes, and no further", () => {
    for (const color of ["#C9A227", "#B7793F", "#6C7FA8", "#D2B48C", "#E8B523", "#FFFFFF"]) {
      const accent = accentFor(color);
      expect(contrastRatio(accent, WHITE)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      // One step lighter (undo one 0.85 step) must still fail, or we darkened too far.
      const oneStepLighter = rgbToHex(
        hexToRgb(accent).map((channel) => channel / 0.85) as [number, number, number],
      );
      if (oneStepLighter !== color.toUpperCase()) {
        expect(contrastRatio(oneStepLighter, WHITE)).toBeLessThan(MIN_TEXT_CONTRAST + 0.2);
      }
    }
  });

  it("darkens Turmeric to a readable ochre", () => {
    expect(accentFor("#C9A227")).toBe("#7B6318");
  });
});

describe("strokeOn", () => {
  it("draws light flats on dark tiles and dark flats on light tiles, as in the mockups", () => {
    expect(strokeOn("#8E3328")).toBe("light");
    expect(strokeOn("#2E3A87")).toBe("light");
    expect(strokeOn("#2F3B2C")).toBe("light");
    expect(strokeOn("#C9A227")).toBe("dark");
    expect(strokeOn("#E6DCC8")).toBe("dark");
  });
});
