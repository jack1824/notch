import { describe, expect, it } from "vitest";
import {
  accentFor,
  accentStyle,
  contrastRatio,
  hexToRgb,
  MIN_TEXT_CONTRAST,
  rgbToHex,
  strokeOn,
  textOn,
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

describe("textOn", () => {
  it("keeps white on dark colors and night on light ones", () => {
    expect(textOn("#8E3328")).toBe(WHITE);
    expect(textOn("#E6DCC8")).toBe("#17181F");
  });

  it("falls back to black on mid tones where white and night both fail", () => {
    // Faded denim: white 4.0:1, night 4.4:1
    expect(textOn("#6C7FA8")).toBe("#000000");
  });

  it("reaches 4.5:1 on every color in a sweep of the RGB cube", () => {
    for (let r = 0; r <= 255; r += 17) {
      for (let g = 0; g <= 255; g += 17) {
        for (let b = 0; b <= 255; b += 17) {
          const fill = rgbToHex([r, g, b]);
          expect(contrastRatio(textOn(fill), fill)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
        }
      }
    }
  });
});

describe("accentStyle", () => {
  it("sets the checked accent and white text together", () => {
    expect(accentStyle("#C9A227")).toEqual({ "--accent": "#7B6318", "--on-accent": WHITE });
    expect(accentStyle("#8E3328")).toEqual({ "--accent": "#8E3328", "--on-accent": WHITE });
  });
});
