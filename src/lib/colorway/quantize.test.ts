import { describe, expect, it } from "vitest";
import { backgroundIndex, clampColorCount, COLOR_COUNT, extractColors } from "./quantize";
import { flowerPrint, GREY, KHADI, MADDER, paintImage, SCATTERED_A, SCATTERED_B, scatteredPrint } from "./test-images";

// Full-size images: given room so a busy machine (the whole suite in parallel) does not time it out.
const SLOW_IMAGE_TEST_MS = 20_000;

describe("clampColorCount", () => {
  it("keeps N inside the plan's 2 to 16, default 6", () => {
    expect(COLOR_COUNT).toEqual({ min: 2, max: 16, default: 6 });
    expect(clampColorCount(6)).toBe(6);
    expect(clampColorCount(1)).toBe(2);
    expect(clampColorCount(0)).toBe(2);
    expect(clampColorCount(40)).toBe(16);
    expect(clampColorCount(6.4)).toBe(6);
    expect(clampColorCount(Number.NaN)).toBe(6);
    expect(clampColorCount(Number.POSITIVE_INFINITY)).toBe(6);
  });
});

describe("extractColors", () => {
  it("returns an indexed print's own colors, named, most pixels first", () => {
    const colors = extractColors(flowerPrint());
    expect(colors).toEqual([
      { hex: KHADI, name: "Raw khadi", count: 60, share: 0.6 },
      { hex: MADDER, name: "Madder red", count: 30, share: 0.3 },
      { hex: GREY, name: "Monsoon grey", count: 10, share: 0.1 },
    ]);
  });

  it("finds the flat colors exactly under anti-aliased edges, and counts every pixel", () => {
    // Four flat colors in quarters with a blended seam between each pair: 40 x 40.
    const flats = ["#E6DCC8", "#8E3328", "#2E3A87", "#C9A227"];
    const image = paintImage(40, 40, (x, y) => {
      const quarter = (y < 20 ? 0 : 2) + (x < 20 ? 0 : 1);
      // A one-pixel seam of in-between colors along x = 20 and y = 20.
      if (x === 20 || y === 20) {
        const shade = (x * 7 + y * 3) % 200;
        return `#${[shade + 30, 90, 120].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
      }
      return flats[quarter];
    });
    const colors = extractColors(image, 4);
    expect(colors).toHaveLength(4);
    expect(colors.map((color) => color.hex).sort()).toEqual([...flats].sort());
    expect(colors.reduce((sum, color) => sum + color.count, 0)).toBe(40 * 40);
    expect(colors.reduce((sum, color) => sum + color.share, 0)).toBeCloseTo(1, 10);
  });

  it("returns exactly N colors for a photo-like image (bins), the same every time", () => {
    // 256 x 256 gradient: 65,536 distinct colors, past the exact counter.
    const image = paintImage(256, 256, (x, y) => `#${[x, y, 128].map((c) => c.toString(16).padStart(2, "0")).join("")}`);
    const first = extractColors(image, 6);
    expect(first).toHaveLength(6);
    expect(first.reduce((sum, color) => sum + color.count, 0)).toBe(256 * 256);
    // Most pixels first.
    for (let i = 1; i < first.length; i += 1) expect(first[i - 1].count).toBeGreaterThanOrEqual(first[i].count);
    expect(extractColors(image, 6)).toEqual(first);
    // The colors spread over the gradient rather than bunching.
    const reds = first.map((color) => parseInt(color.hex.slice(1, 3), 16));
    expect(Math.max(...reds) - Math.min(...reds)).toBeGreaterThan(100);
  });

  it("gives fewer colors than N when the print has fewer, and one for a single color", () => {
    expect(extractColors(flowerPrint(), 16)).toHaveLength(3);
    const plain = extractColors(paintImage(7, 3, () => MADDER), 6);
    expect(plain).toEqual([{ hex: MADDER, name: "Madder red", count: 21, share: 1 }]);
    expect(extractColors(paintImage(1, 1, () => "#2E3A87"), 2)).toEqual([{ hex: "#2E3A87", name: "Indigo", count: 1, share: 1 }]);
  });

  it("always returns exactly N colors, or all of them, so quantizing again with that count gives the same", () => {
    // Prints that once came up one short: asked for 9, SCATTERED_A gave 8, and asked for 8 it
    // gave 8 other colors, so a saved colorway reopened on the wrong ones.
    for (const [rows, distinct] of [
      [SCATTERED_A, 20],
      [SCATTERED_B, 15],
    ] as const) {
      const image = scatteredPrint(rows);
      for (let n = 2; n <= 16; n += 1) {
        const colors = extractColors(image, n);
        expect(colors).toHaveLength(Math.min(n, distinct));
        expect(new Set(colors.map((color) => color.hex)).size).toBe(colors.length);
        expect(colors.reduce((sum, color) => sum + color.count, 0)).toBe(64);
        expect(extractColors(image, colors.length)).toEqual(colors);
      }
    }
  });

  it("merges to N when asked for fewer colors than the print has", () => {
    const two = extractColors(flowerPrint(), 2);
    expect(two).toHaveLength(2);
    expect(two[0]).toMatchObject({ hex: KHADI, count: 60 });
    expect(two.reduce((sum, color) => sum + color.count, 0)).toBe(100);
  });

  it("leaves transparent pixels out, and returns [] for empty or clear images", () => {
    const motif = paintImage(4, 4, (x, y) => (x === 0 || y === 0 ? null : MADDER));
    expect(extractColors(motif)).toEqual([{ hex: MADDER, name: "Madder red", count: 9, share: 1 }]);
    expect(extractColors(paintImage(0, 0, () => null))).toEqual([]);
    expect(extractColors(paintImage(5, 5, () => null))).toEqual([]);
    // A half-transparent pixel counts only when the threshold lets it.
    const faint = paintImage(1, 1, () => MADDER);
    faint.data[3] = 100;
    expect(extractColors(faint)).toEqual([]);
    expect(extractColors(faint, 6, { alphaThreshold: 50 })).toHaveLength(1);
  });

  it("throws on a pixel buffer that does not match the size", () => {
    expect(() => extractColors({ width: 2, height: 2, data: new Uint8ClampedArray(15) })).toThrow(/16 bytes/);
    expect(() => extractColors({ width: -1, height: 2, data: new Uint8ClampedArray(0) })).toThrow();
  });

  it("handles a full-size print quickly", () => {
    const flats = ["#E6DCC8", "#8E3328", "#6F7479", "#2E3A87"];
    const image = paintImage(2048, 2048, (x, y) => flats[((x >> 6) + (y >> 6)) % 4]);
    const started = performance.now();
    const colors = extractColors(image, 6);
    expect(performance.now() - started).toBeLessThan(3000);
    expect(colors.map((color) => color.count)).toEqual([1048576, 1048576, 1048576, 1048576]);
  }, SLOW_IMAGE_TEST_MS);
});

describe("backgroundIndex", () => {
  it("is the color most of the outer edge falls on", () => {
    const image = flowerPrint();
    const colors = extractColors(image);
    expect(backgroundIndex(image, colors)).toBe(0);
    // A big centered motif with a thin ground: the motif has more pixels, the ground the edge.
    const framed = paintImage(10, 10, (x, y) => (x === 0 || y === 0 || x === 9 || y === 9 ? KHADI : MADDER));
    const framedColors = extractColors(framed);
    expect(framedColors[0].hex).toBe(MADDER);
    expect(backgroundIndex(framed, framedColors)).toBe(1);
  });

  it("falls back to the biggest color for a clear edge, and -1 with no colors", () => {
    const clearEdge = paintImage(5, 5, (x, y) => (x === 0 || y === 0 || x === 4 || y === 4 ? null : MADDER));
    expect(backgroundIndex(clearEdge, extractColors(clearEdge))).toBe(0);
    expect(backgroundIndex(clearEdge, [])).toBe(-1);
    // One row and one column images visit each edge pixel once.
    expect(backgroundIndex(paintImage(1, 1, () => GREY), [{ hex: KHADI }, { hex: GREY }])).toBe(1);
    expect(backgroundIndex(paintImage(6, 1, () => GREY), [{ hex: KHADI }, { hex: GREY }])).toBe(1);
  });
});
