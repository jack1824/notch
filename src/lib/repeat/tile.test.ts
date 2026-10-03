import { describe, expect, it } from "vitest";
import { flatImage, latticeTile, makeImage, noiseTile, rgb, tiled } from "./fixtures";
import { deltaE76, rgbHex, rgbToLab } from "./pixels";
import { analyzeTileFile } from "./tile";

// Full-size images: given room so a busy machine (the whole suite in parallel) does not time it out.
const SLOW_IMAGE_TEST_MS = 20_000;

const KHADI = rgb("#E6DCC8");
const KUMKUM = rgb("#8E3328");
const INDIGO = rgb("#2E3A87");

describe("analyzeTileFile", () => {
  it("reads a single repeat with no border", () => {
    expect(analyzeTileFile(latticeTile(90, 60, { drop: 0.5 }))).toEqual({
      widthPx: 90,
      heightPx: 60,
      transparentEdgePx: { top: 0, right: 0, bottom: 0, left: 0 },
      repeatsAcross: 1,
      repeatsDown: 1,
    });
  });

  it("finds a 2 x 2 or 3 x 1 preview saved instead of the tile", () => {
    const tile = latticeTile(40, 30, {});
    expect(analyzeTileFile(tiled(tile, 2, 2))).toMatchObject({ repeatsAcross: 2, repeatsDown: 2 });
    expect(analyzeTileFile(tiled(tile, 3, 1))).toMatchObject({ repeatsAcross: 3, repeatsDown: 1 });
    // Noise copies too: the copies are identical pixel for pixel.
    expect(analyzeTileFile(tiled(noiseTile(50, 50, [120, 110, 90], 30, 4), 2, 1))).toMatchObject({ repeatsAcross: 2, repeatsDown: 1 });
  });

  it("does not mistake a flat file or a texture for copies", () => {
    expect(analyzeTileFile(flatImage(120, 120, KHADI))).toMatchObject({ repeatsAcross: 1, repeatsDown: 1 });
    expect(analyzeTileFile(noiseTile(120, 120, [120, 110, 90], 30, 2))).toMatchObject({ repeatsAcross: 1, repeatsDown: 1 });
    // A prime width cannot split into copies.
    expect(analyzeTileFile(latticeTile(101, 7, {}))).toMatchObject({ repeatsAcross: 1 });
  });

  it("reads a stripe as one repeat along the axis it never changes on", () => {
    // Three uneven bands down the tile: one repeat. Every shift across matches, so the shift alone proves nothing.
    const band = (y: number, h: number) => (y < h * 0.2 ? KUMKUM : y < h * 0.55 ? KHADI : INDIGO);
    const stripes = makeImage(360, 240, (_, y) => band(y, 240));
    expect(analyzeTileFile(stripes)).toMatchObject({ repeatsAcross: 1, repeatsDown: 1 });
    expect(analyzeTileFile(makeImage(1800, 1800, (_, y) => band(y, 1800)))).toMatchObject({ repeatsAcross: 1, repeatsDown: 1 });
    // Bands across a long thin tile, the other way round.
    expect(analyzeTileFile(makeImage(3780, 60, (x) => band(x, 3780)))).toMatchObject({ repeatsAcross: 1, repeatsDown: 1 });
    // Two stripe repeats stacked are still two copies down, and still one across.
    expect(analyzeTileFile(tiled(stripes, 1, 2))).toMatchObject({ repeatsAcross: 1, repeatsDown: 2 });
  });

  it("reads a tile with one small motif on a plain ground as one repeat", () => {
    // One 40 px motif on an 1800 px tile (15 cm at 300 DPI) covers 0.16% of it.
    for (const r of [40, 60, 120]) {
      const sparse = makeImage(1800, 1800, (x, y) => (Math.hypot(x - 700, y - 500) < r ? KUMKUM : KHADI));
      expect(analyzeTileFile(sparse), `r ${r}`).toMatchObject({ repeatsAcross: 1, repeatsDown: 1 });
    }
    // But a 2 x 2 preview of a sparse tile is still four copies.
    const motif = makeImage(300, 300, (x, y) => (Math.hypot(x - 120, y - 90) < 30 ? KUMKUM : KHADI));
    expect(analyzeTileFile(tiled(motif, 2, 2))).toMatchObject({ repeatsAcross: 2, repeatsDown: 2 });
  }, SLOW_IMAGE_TEST_MS);

  it("measures transparent borders on each side", () => {
    const framed = makeImage(100, 80, (x, y) => (x < 10 || y >= 75 ? [0, 0, 0, 0] : [...KHADI, 255]));
    expect(analyzeTileFile(framed).transparentEdgePx).toEqual({ top: 0, right: 0, bottom: 5, left: 10 });
    // Near-zero alpha from antialiasing counts as empty.
    const faint = makeImage(20, 20, (x) => (x === 19 ? [0, 0, 0, 2] : [...KHADI, 255]));
    expect(analyzeTileFile(faint).transparentEdgePx.right).toBe(1);
  });

  it("reports a fully transparent file as all border", () => {
    const empty = makeImage(12, 8, () => [0, 0, 0, 0]);
    expect(analyzeTileFile(empty).transparentEdgePx).toEqual({ top: 8, right: 12, bottom: 8, left: 12 });
  });

  it("reads a large file by sampling", () => {
    const tile = latticeTile(600, 400, {});
    const started = performance.now();
    expect(analyzeTileFile(tiled(tile, 2, 2))).toMatchObject({ repeatsAcross: 2, repeatsDown: 2 });
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it("refuses an image with no pixels", () => {
    expect(() => analyzeTileFile({ width: 0, height: 0, data: new Uint8ClampedArray(0) })).toThrow(RangeError);
  });
});

describe("pixel color math", () => {
  it("matches known Lab values and deltaE", () => {
    const white = rgbToLab([255, 255, 255]);
    expect(white[0]).toBeCloseTo(100, 1);
    expect(Math.abs(white[1])).toBeLessThan(0.5);
    expect(rgbToLab([0, 0, 0])).toEqual([0, 0, 0]);
    expect(deltaE76(rgbToLab([255, 255, 255]), rgbToLab([0, 0, 0]))).toBeCloseTo(100, 0);
    // Fractional channels (composited pixels) convert too.
    expect(rgbToLab([127.5, 127.5, 127.5])[0]).toBeGreaterThan(rgbToLab([127, 127, 127])[0]);
  });

  it("formats hex, clamping and rounding", () => {
    expect(rgbHex([142, 51, 40])).toBe("#8E3328");
    expect(rgbHex([300, -4, 15.6])).toBe("#FF0010");
  });
});
