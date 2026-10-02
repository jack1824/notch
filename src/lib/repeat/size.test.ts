import { describe, expect, it } from "vitest";
import {
  CANVAS_LIMITS,
  canvasLimitsFor,
  cmToInches,
  cmToPx,
  effectiveDpi,
  exportPixels,
  fitsCanvas,
  formatCm,
  formatTileSize,
  inchesToCm,
  previewPxPerCm,
  pxToCm,
  validateRepeatSpec,
} from "./size";

describe("real-size math", () => {
  it("reproduces the mockup's resolution line: 32 cm at 300 DPI is 3780 px", () => {
    // RepeatMaker.dc.html:141, Math.round(size / 2.54 * 300).
    expect(cmToPx(32, 300)).toBe(3780);
    expect(cmToPx(28, 300)).toBe(3307);
    expect(cmToPx(37.3, 300)).toBe(4406);
  });

  it("converts cm, inches and pixels both ways", () => {
    expect(cmToInches(2.54)).toBe(1);
    expect(inchesToCm(44)).toBeCloseTo(111.76, 5);
    expect(pxToCm(3780, 300)).toBeCloseTo(32.004, 3);
    expect(cmToPx(pxToCm(1234, 150), 150)).toBe(1234);
  });

  it("gives the effective DPI the plan defines, and 0 for no size", () => {
    expect(effectiveDpi(3780, 32)).toBeCloseTo(300.04, 2);
    // 28 cm at 3307 px is 299.97 DPI: it rounds to 300, the standard.
    expect(Math.round(effectiveDpi(3307, 28))).toBe(300);
    expect(effectiveDpi(1000, 0)).toBe(0);
    expect(effectiveDpi(0, 10)).toBe(0);
  });

  it("checks canvas limits per device: iOS at 4096 x 4096 in area, other browsers far larger", () => {
    expect(fitsCanvas(4096, 4096, CANVAS_LIMITS.ios)).toBe(true);
    expect(fitsCanvas(4097, 4096, CANVAS_LIMITS.ios)).toBe(false);
    expect(4096 * 4096).toBe(CANVAS_LIMITS.ios.maxArea);
    // Other browsers: a 37.3 cm tile (4406 px) and a 64 cm one (7559 px) fit; a side over 32,767 does not.
    expect(fitsCanvas(4406, 4406)).toBe(true);
    expect(fitsCanvas(7559, 7559)).toBe(true);
    expect(fitsCanvas(32_768, 10)).toBe(false);
    expect(fitsCanvas(10_837, 10_837)).toBe(false);
  });

  it("picks the iOS limits for iPhones and iPads, including iPads that report a Mac", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
    const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
    expect(canvasLimitsFor({ userAgent: iphone })).toBe(CANVAS_LIMITS.ios);
    expect(canvasLimitsFor({ userAgent: mac, maxTouchPoints: 5 })).toBe(CANVAS_LIMITS.ios);
    expect(canvasLimitsFor({ userAgent: mac, maxTouchPoints: 0 })).toBe(CANVAS_LIMITS.other);
    expect(canvasLimitsFor({ userAgent: android, maxTouchPoints: 5 })).toBe(CANVAS_LIMITS.other);
  });
});

describe("exportPixels", () => {
  it("rounds a straight tile to whole pixels and keeps it as its own block", () => {
    const pixels = exportPixels({ layout: "straight", tileWidthCm: 32, tileHeightCm: 32 });
    expect(pixels).toMatchObject({ widthPx: 3780, heightPx: 3780, dropPx: 0, stepPx: 0 });
    expect(pixels.block).toMatchObject({ columns: 1, rows: 1, widthPx: 3780, heightPx: 3780, widthCm: 32, heightCm: 32 });
    expect(pixels.widthIn).toBeCloseTo(12.598, 3);
    expect(pixels.tileFitsCanvas).toBe(true);
  });

  it("makes a half-drop tile an even number of pixels tall so the drop is whole", () => {
    // 28 cm is 3307.09 px: 3308 is the nearest even height, a 1654 px drop.
    const pixels = exportPixels({ layout: "half_drop", tileWidthCm: 28, tileHeightCm: 28 });
    expect(pixels).toMatchObject({ widthPx: 3307, heightPx: 3308, dropPx: 1654, stepPx: 0 });
    expect(pixels.dpiY).toBeCloseTo(300.08, 2);
    expect(pixels.block).toMatchObject({ columns: 2, rows: 1, widthPx: 6614, heightPx: 3308, widthCm: 56 });
    // Two 28 cm tiles side by side at 300 DPI is 21.9 million pixels: fine on a laptop, over the iOS limit.
    expect(pixels).toMatchObject({ tileFitsCanvas: true, blockFitsCanvas: true });
    expect(exportPixels({ layout: "half_drop", tileWidthCm: 28, tileHeightCm: 28, canvas: CANVAS_LIMITS.ios })).toMatchObject({
      tileFitsCanvas: true,
      blockFitsCanvas: false,
    });
  });

  it("makes a brick tile an even number of pixels wide, and mirror a 2 x 2 block", () => {
    expect(exportPixels({ layout: "brick", tileWidthCm: 28, tileHeightCm: 20 })).toMatchObject({ widthPx: 3308, stepPx: 1654 });
    expect(exportPixels({ layout: "mirror", tileWidthCm: 10, tileHeightCm: 10, dpi: 150 }).block).toMatchObject({
      columns: 2,
      rows: 2,
      widthPx: 1182,
      heightPx: 1182,
    });
  });

  it("finds the block for a one-third drop, and none for an awkward drop", () => {
    const third = exportPixels({ layout: "custom", offsetYPct: 100 / 3, tileWidthCm: 30, tileHeightCm: 30 });
    expect(third).toMatchObject({ heightPx: 3543, dropPx: 1181 });
    expect(third.block).toMatchObject({ columns: 3, rows: 1 });
    expect(exportPixels({ layout: "custom", offsetYPct: 33, tileWidthCm: 28, tileHeightCm: 28 }).block).toBeNull();
  });

  it("uses the chosen DPI, and never rounds a tiny tile to 0 pixels", () => {
    expect(exportPixels({ layout: "straight", tileWidthCm: 32, tileHeightCm: 32, dpi: 150 }).widthPx).toBe(1890);
    expect(exportPixels({ layout: "straight", tileWidthCm: 0.01, tileHeightCm: 0.01, dpi: 72 }).widthPx).toBe(1);
    expect(exportPixels({ layout: "half_drop", tileWidthCm: 0.01, tileHeightCm: 0.01, dpi: 72 }).heightPx).toBe(2);
  });
});

describe("validateRepeatSpec", () => {
  it("accepts the mockup's settings", () => {
    expect(validateRepeatSpec({ layout: "half_drop", tileWidthCm: 32, tileHeightCm: 32 })).toEqual([]);
  });

  it("asks for a size, a whole DPI and one custom offset", () => {
    expect(validateRepeatSpec({ layout: "straight", tileWidthCm: 0, tileHeightCm: Number.NaN })).toEqual([
      "Enter a tile width above 0 cm.",
      "Enter a tile height above 0 cm.",
    ]);
    expect(validateRepeatSpec({ layout: "straight", tileWidthCm: 10, tileHeightCm: 10, dpi: 299.5 })).toEqual([
      "Enter a DPI as a whole number above 0, such as 300.",
    ]);
    expect(validateRepeatSpec({ layout: "custom", tileWidthCm: 10, tileHeightCm: 10, offsetXPct: 20, offsetYPct: 30 })).toEqual([
      "Use a drop or a step, not both. Set one of them to 0%.",
    ]);
    expect(validateRepeatSpec({ layout: "custom", tileWidthCm: 10, tileHeightCm: 10, offsetYPct: 120 })).toEqual([
      "Enter a drop between 0 and 100%.",
    ]);
    // The other layouts ignore leftover custom offsets.
    expect(validateRepeatSpec({ layout: "brick", tileWidthCm: 10, tileHeightCm: 10, offsetXPct: 20, offsetYPct: 30 })).toEqual([]);
  });

  it("accepts every size the mockup and the fit check suggest, and their printer blocks, outside iOS", () => {
    for (const cm of [28, 32, 37.3, 49, 64]) {
      for (const layout of ["straight", "half_drop", "brick", "mirror"] as const) {
        expect(validateRepeatSpec({ layout, tileWidthCm: cm, tileHeightCm: cm }), `${layout} ${cm}`).toEqual([]);
      }
    }
    // The mockup's default, a 32 cm half-drop: its two-tile block fits too, and so does a 28 cm mirror block.
    expect(exportPixels({ layout: "half_drop", tileWidthCm: 32, tileHeightCm: 32 }).blockFitsCanvas).toBe(true);
    expect(exportPixels({ layout: "mirror", tileWidthCm: 28, tileHeightCm: 28 }).blockFitsCanvas).toBe(true);
  });

  it("says when the tile is more than this device can draw, and offers a laptop on iOS", () => {
    expect(validateRepeatSpec({ layout: "straight", tileWidthCm: 150, tileHeightCm: 150 })).toEqual([
      "At 300 DPI this tile is 17717 x 17717 px, more than this device can draw. Use a smaller tile or a lower DPI.",
    ]);
    const ios = CANVAS_LIMITS.ios;
    expect(validateRepeatSpec({ layout: "straight", tileWidthCm: 32, tileHeightCm: 32, canvas: ios })).toEqual([]);
    expect(validateRepeatSpec({ layout: "straight", tileWidthCm: 37.3, tileHeightCm: 37.3, canvas: ios })).toEqual([
      "At 300 DPI this tile is 4406 x 4406 px, more than this device can draw. Use a smaller tile or a lower DPI, or export it on a laptop.",
    ]);
    expect(validateRepeatSpec({ layout: "straight", tileWidthCm: 37.3, tileHeightCm: 37.3, dpi: 200, canvas: ios })).toEqual([]);
  });
});

describe("preview and labels", () => {
  it("uses the mockup's 3.75 px per cm unless fewer than 3 x 3 tiles would show", () => {
    expect(previewPxPerCm({ tileWidthCm: 32, tileHeightCm: 32, viewWidth: 672, viewHeight: 865 })).toBe(3.75);
    expect(previewPxPerCm({ tileWidthCm: 112, tileHeightCm: 56, viewWidth: 672, viewHeight: 865 })).toBe(2);
    expect(previewPxPerCm({ tileWidthCm: 0, tileHeightCm: 32, viewWidth: 672, viewHeight: 865 })).toBe(3.75);
  });

  it("formats sizes as the mockup's mono line", () => {
    expect(formatTileSize(32, 32)).toBe("32 x 32 cm");
    expect(formatTileSize(112 / 3, 28)).toBe("37.3 x 28 cm");
    expect(formatCm(28.04)).toBe("28");
  });
});
