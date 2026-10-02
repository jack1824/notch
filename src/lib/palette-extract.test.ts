import { describe, expect, it } from "vitest";
import { hexToRgb } from "./color";
import { namePalette } from "./palette";
import { extractColors, type Pixels } from "./palette-extract";

// Guards node-vibrant: the quantizer's colors through the pixel ImageClass, named. MMCQ
// averages its boxes, so the hexes shift a little: compare names, not hexes.

/**
 * A picture made of colors, each covering its share of the pixels, with a photo's grain:
 * each channel off by up to `grain` either way (a fixed sequence, so every run is the same).
 */
function pixels(width: number, height: number, parts: [string, number][], { alpha = 255, grain = 6 } = {}): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const jitter = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.round((seed / 2147483648) * 2 * grain - grain);
  };
  let at = 0;
  for (const [hex, share] of parts) {
    const [r, g, b] = hexToRgb(hex);
    const count = Math.round(share * width * height);
    for (let n = 0; n < count && at < width * height; n++, at++) {
      data.set([r + jitter(), g + jitter(), b + jitter(), alpha], at * 4);
    }
  }
  return { data, width, height };
}

describe("extractColors", () => {
  it("finds a laterite wall's colors, most used first", async () => {
    const colors = await extractColors(
      pixels(128, 96, [
        ["#B7793F", 0.5],
        ["#8E4A2A", 0.2],
        ["#5A5046", 0.15],
        ["#D9C3A0", 0.15],
      ]),
    );
    expect(colors.length).toBeGreaterThanOrEqual(4);
    for (const color of colors) expect(color.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(colors.map((color) => color.population)).toEqual(
      [...colors.map((color) => color.population)].sort((a, b) => b - a),
    );
    expect(namePalette(colors).map((color) => color.name)).toEqual(["Laterite", "Rust", "Sand", "Wet stone"]);
  });

  it("finds an Ajrakh print's colors", async () => {
    const colors = await extractColors(
      pixels(120, 100, [
        ["#8E3328", 0.4],
        ["#2E3A87", 0.25],
        ["#3B3F43", 0.2],
        ["#E6DCC8", 0.15],
      ]),
    );
    expect(namePalette(colors).map((color) => color.name)).toEqual(["Madder red", "Indigo", "Charcoal", "Raw khadi"]);
  });

  it("gives nothing for a white or empty picture", async () => {
    expect(await extractColors(pixels(10, 10, [["#FFFFFF", 1]], { grain: 0 }))).toEqual([]);
    expect(await extractColors(pixels(10, 10, [["#8E3328", 1]], { alpha: 0 }))).toEqual([]);
  });

  it("reads a single pixel", async () => {
    const colors = await extractColors(pixels(1, 1, [["#2E3A87", 1]], { grain: 0 }));
    expect(colors).toHaveLength(1);
    expect(namePalette(colors).map((color) => color.name)).toEqual(["Indigo"]);
  });
});
