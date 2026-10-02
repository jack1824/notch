import { describe, expect, it } from "vitest";
import {
  accentFor,
  accentStyle,
  chromaOf,
  ciede2000,
  contrastRatio,
  hexToLab,
  hexToRgb,
  MIN_TEXT_CONTRAST,
  rgbToHex,
  strokeOn,
  textOn,
  WHITE,
  type Lab,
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

describe("hexToLab", () => {
  it("matches the CIE L*a*b* of known colors (D65)", () => {
    const close = ([l, a, b]: Lab, expected: Lab) => {
      expect(l).toBeCloseTo(expected[0], 1);
      expect(a).toBeCloseTo(expected[1], 1);
      expect(b).toBeCloseTo(expected[2], 1);
    };
    close(hexToLab("#FFFFFF"), [100, 0, 0]);
    close(hexToLab("#000000"), [0, 0, 0]);
    close(hexToLab("#FF0000"), [53.24, 80.09, 67.2]);
    close(hexToLab("#808080"), [53.59, 0, 0]);
  });

  it("gives greys no chroma", () => {
    expect(chromaOf(hexToLab("#808080"))).toBeLessThan(0.01);
    expect(chromaOf(hexToLab("#8E3328"))).toBeGreaterThan(30);
  });
});

describe("ciede2000", () => {
  // Sharma, Wu and Dalal (2005), "The CIEDE2000 color-difference formula: implementation
  // notes, supplementary test data and mathematical observations", table 1: all 34 pairs.
  const pairs: [Lab, Lab, number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1.0],
    [[50, -0.9009, -85.5211], [50, 0, -82.7485], 1.0],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, -1, 2], [50, 0, 0], 2.3669],
    [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
    [[50, 2.49, -0.001], [50, -2.49, 0.001], 7.1792],
    [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
    [[50, 2.49, -0.001], [50, -2.49, 0.0012], 7.2195],
    [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
    [[50, -0.001, 2.49], [50, 0.001, -2.49], 4.8045],
    [[50, -0.001, 2.49], [50, 0.0011, -2.49], 4.7461],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[50, 2.5, 0], [58, 24, 15], 19.4535],
    [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
    [[50, 2.5, 0], [50, 3.2972, 0], 1.0],
    [[50, 2.5, 0], [50, 1.8634, 0.5757], 1.0],
    [[50, 2.5, 0], [50, 3.2592, 0.335], 1.0],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
    [[61.2901, 3.7196, -5.3901], [61.4292, 2.248, -4.962], 1.8731],
    [[35.0831, -44.1164, 3.7933], [35.0232, -40.0716, 1.5901], 1.8645],
    [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
    [[36.4612, 47.858, 18.3852], [36.2715, 50.5065, 21.2231], 1.4146],
    [[90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447], 1.4441],
    [[90.9257, -0.5406, -0.9208], [88.6381, -0.8985, -0.7239], 1.5381],
    [[6.7747, -0.2908, -2.4247], [5.8714, -0.0985, -2.2286], 0.6377],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];

  it.each(pairs)("matches Sharma's test data: %j to %j is %d", (a, b, expected) => {
    expect(Math.abs(ciede2000(a, b) - expected)).toBeLessThan(1e-4);
    // Symmetric.
    expect(Math.abs(ciede2000(b, a) - expected)).toBeLessThan(1e-4);
  });

  it("is zero for the same color", () => {
    const lab = hexToLab("#8E3328");
    expect(ciede2000(lab, lab)).toBe(0);
  });
});
