import { describe, expect, it } from "vitest";
import { makeImage, noiseTile, rgb } from "../repeat/fixtures";
import { countPrintColors } from "./colors";

// Full-size images: given room so a busy machine (the whole suite in parallel) does not time it out.
const SLOW_IMAGE_TEST_MS = 20_000;

const KHADI = rgb("#E6DCC8");
const KUMKUM = rgb("#8E3328");
const STONE = rgb("#6F7479");
const INDIGO = rgb("#2E3A87");

/** A motif on a ground with antialiased edges: the edge pixels are blends, not inks. */
function motif(size: number) {
  return makeImage(size, size, (x, y) => {
    const d = Math.hypot(x - size / 2, y - size / 2) - size / 4;
    // 1.5 px soft edge between the disc and the ground.
    const t = Math.min(1, Math.max(0, 0.5 - d / 1.5));
    if (x < size / 6) return STONE;
    return [0, 1, 2].map((i) => KUMKUM[i] * t + KHADI[i] * (1 - t)) as [number, number, number];
  });
}

describe("countPrintColors", () => {
  it("counts the inks of a motif and ignores the antialiased edges", () => {
    const result = countPrintColors(motif(200));
    expect(result.count).toBe(3);
    expect(result.capped).toBe(false);
    expect(result.colors[0].hex).toBe("#E6DCC8");
    expect(result.colors.map((c) => c.hex)).toEqual(expect.arrayContaining(["#E6DCC8", "#8E3328", "#6F7479"]));
  });

  it("counts a two-ink dot print as two inks, at print size and at preview size", () => {
    // Indigo dots on khadi with a canvas-like antialiased edge: the edge blends are not inks.
    const dots = (size: number, spacing: number, r: number, soft = 1) =>
      makeImage(size, size, (x, y) => {
        const cx = (Math.floor(x / spacing) + 0.5) * spacing;
        const cy = (Math.floor(y / spacing) + 0.5) * spacing;
        const t = Math.min(1, Math.max(0, 0.5 - (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r) / soft));
        return [0, 1, 2].map((i) => INDIGO[i] * t + KHADI[i] * (1 - t)) as [number, number, number];
      });
    // 4 mm, 2 mm, 1.5 mm and 1 mm dots on a 10 cm tile at 300 DPI.
    for (const [spacing, r] of [[118, 24], [59, 12], [47, 9], [35, 6]]) {
      expect(countPrintColors(dots(1180, spacing, r)).count, `r ${r}`).toBe(2);
    }
    // A preview: 8 px dots with a 1.5 px soft edge on a 320 px tile.
    expect(countPrintColors(dots(320, 40, 8, 1.5)).count).toBe(2);
  }, SLOW_IMAGE_TEST_MS);

  it("counts antialiased line art as its inks, and keeps a real third ink between two others", () => {
    // 3 px diagonal kumkum lines on khadi, antialiased.
    const lines = makeImage(600, 600, (x, y) => {
      const d = Math.abs(((x + y) % 40) - 20) - 1.5;
      const t = Math.min(1, Math.max(0, 0.5 - d));
      return [0, 1, 2].map((i) => KUMKUM[i] * t + KHADI[i] * (1 - t)) as [number, number, number];
    });
    expect(countPrintColors(lines).count).toBe(2);
    // A grid of 2 px soft lines: the inside corners where lines cross ramp diagonally.
    const grid = makeImage(400, 400, (x, y) => {
      const d = Math.min(Math.abs(((x + 0.5) % 20) - 10), Math.abs(((y + 0.5) % 20) - 10)) - 1;
      const t = Math.min(1, Math.max(0, 0.5 - d / 1.5));
      return [0, 1, 2].map((i) => INDIGO[i] * t + KHADI[i] * (1 - t)) as [number, number, number];
    });
    expect(countPrintColors(grid).count).toBe(2);
    // A pink exactly halfway between kumkum and khadi, printed as its own area: a third screen.
    const pink = [0, 1, 2].map((i) => Math.round((KUMKUM[i] + KHADI[i]) / 2)) as [number, number, number];
    const bands = makeImage(300, 300, (x) => (x < 100 ? KUMKUM : x < 200 ? pink : KHADI));
    expect(countPrintColors(bands).count).toBe(3);
  });

  it("merges noise around one ink, and keeps clearly different inks apart", () => {
    expect(countPrintColors(noiseTile(100, 100, [180, 160, 130], 6, 3)).count).toBe(1);
    const stripes = makeImage(100, 10, (x) => {
      const palette = ["#E6DCC8", "#8E3328", "#6F7479", "#2E3A87", "#C9A227", "#3B3F43", "#B7793F", "#F4EFE3", "#1F2754", "#5A5046"];
      return rgb(palette[Math.floor(x / 10)]);
    });
    expect(countPrintColors(stripes).count).toBe(10);
  });

  it("leaves out transparent pixels and tiny specks", () => {
    const sparse = makeImage(100, 100, (x, y) => (x < 50 ? [0, 0, 0, 0] : x === 99 && y === 0 ? [0, 0, 255, 255] : [...KHADI, 255]));
    expect(countPrintColors(sparse)).toMatchObject({ count: 1 });
    expect(countPrintColors(makeImage(4, 4, () => [10, 10, 10, 0]))).toEqual({ count: 0, capped: false, colors: [] });
  });

  it("stops at the cap on a photograph-like gradient", () => {
    const photo = makeImage(256, 256, (x, y) => [x, y, (x + y) / 2]);
    const result = countPrintColors(photo, { maxColors: 12 });
    expect(result.capped).toBe(true);
    expect(result.count).toBeLessThanOrEqual(12);
  });

  it("works on one pixel and refuses an empty image", () => {
    expect(countPrintColors(makeImage(1, 1, () => KUMKUM)).colors).toEqual([{ hex: "#8E3328", share: 1 }]);
    expect(() => countPrintColors({ width: 0, height: 0, data: new Uint8ClampedArray(0) })).toThrow(RangeError);
  });
});
