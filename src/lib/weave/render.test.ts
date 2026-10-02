import { describe, expect, it } from "vitest";
import { hexToRgb } from "../color";
import { setPicks } from "./draft";
import { drawdownColors } from "./drawdown";
import { presetDraft } from "./presets";
import {
  DRAFT_COLORS,
  fullDraftLayout,
  largestCellSize,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIDE,
  renderDrawdown,
  renderFullDraft,
  type RgbaImage,
} from "./render";
import { KORA, MADDER } from "./types";

function pixel(image: RgbaImage, x: number, y: number): number[] {
  const k = (y * image.width + x) * 4;
  return Array.from(image.data.slice(k, k + 4));
}

const rgba = (hex: string) => [...hexToRgb(hex), 255];

describe("renderDrawdown", () => {
  const draft = presetDraft("twill22");

  it("is 13px per cell like the mockup, with no grid, every cell in its cloth color", () => {
    const image = renderDrawdown(draft);
    expect([image.width, image.height]).toEqual([312, 312]);
    expect(image.data).toHaveLength(312 * 312 * 4);
    const colors = drawdownColors(draft);
    for (let j = 0; j < 24; j++) {
      for (let i = 0; i < 24; i++) {
        expect(pixel(image, i * 13, j * 13)).toEqual(rgba(colors[j][i]));
        expect(pixel(image, i * 13 + 12, j * 13 + 12)).toEqual(rgba(colors[j][i]));
      }
    }
    // End 7 on pick 2 is madder (the stripe, lifted); on pick 1 it is the weft.
    expect(pixel(image, 6 * 13 + 6, 1 * 13 + 6)).toEqual(rgba(MADDER));
    expect(pixel(image, 6 * 13 + 6, 0 * 13 + 6)).toEqual(rgba(KORA));
  });

  it("makes one pixel per cell at size 1, and rounds other sizes", () => {
    const image = renderDrawdown(draft, { cellSize: 1 });
    expect([image.width, image.height]).toEqual([24, 24]);
    const colors = drawdownColors(draft);
    colors.forEach((row, j) => row.forEach((hex, i) => expect(pixel(image, i, j)).toEqual(rgba(hex))));
    expect(renderDrawdown(draft, { cellSize: 2.4 }).width).toBe(48);
  });

  it("draws the editor's grid when asked: 1px lines and a 1px border", () => {
    const image = renderDrawdown(draft, { grid: true });
    expect([image.width, image.height]).toEqual([24 * 13 + 23 + 2, 24 * 13 + 23 + 2]);
    expect(pixel(image, 0, 0)).toEqual(rgba(DRAFT_COLORS.border));
    expect(pixel(image, image.width - 1, 100)).toEqual(rgba(DRAFT_COLORS.border));
    expect(pixel(image, 14, 5)).toEqual(rgba(DRAFT_COLORS.line));
    expect(pixel(image, 5, 14)).toEqual(rgba(DRAFT_COLORS.line));
    const colors = drawdownColors(draft);
    expect(pixel(image, 1 + 3 * 14 + 6, 1 + 2 * 14 + 6)).toEqual(rgba(colors[2][3]));
  });

  it("gives an empty image for an empty draft", () => {
    const image = renderDrawdown({ ...draft, threading: [] });
    expect(image).toMatchObject({ width: 0, height: 312 });
    expect(image.data).toHaveLength(0);
  });

  it("is opaque everywhere", () => {
    const { data } = renderDrawdown(presetDraft("dobby"), { cellSize: 3, grid: true });
    for (let k = 3; k < data.length; k += 4) expect(data[k]).toBe(255);
  });
});

describe("renderFullDraft", () => {
  const draft = presetDraft("twill22");

  it("lays the four grids out like the mockup: 13px cells, 14px apart side by side, 6px top to bottom", () => {
    const layout = fullDraftLayout(draft);
    expect(layout).toEqual({
      width: 337 + 14 + 57,
      height: 57 + 6 + 337,
      cellSize: 13,
      threading: { x: 0, y: 0, width: 337, height: 57 },
      tieup: { x: 351, y: 0, width: 57, height: 57 },
      drawdown: { x: 0, y: 63, width: 337, height: 337 },
      treadling: { x: 351, y: 63, width: 57, height: 337 },
    });
    const image = renderFullDraft(draft);
    expect([image.width, image.height]).toEqual([408, 400]);
    // The rows of paper between the threading and the drawdown: 57 to 62.
    for (let y = 57; y < 63; y++) expect(pixel(image, 100, y)).toEqual(rgba(DRAFT_COLORS.background));
    expect(pixel(image, 100, 63)).toEqual(rgba(DRAFT_COLORS.border));
  });

  it("takes each gap on its own", () => {
    const layout = fullDraftLayout(draft, { gapX: 30, gapY: 0 });
    expect(layout.tieup).toMatchObject({ x: 337 + 30, y: 0 });
    expect(layout.drawdown).toMatchObject({ x: 0, y: 57 });
    expect(layout.treadling).toMatchObject({ x: 367, y: 57 });
    expect([layout.width, layout.height]).toEqual([337 + 30 + 57, 57 + 337]);
  });

  const center = (rect: { x: number; y: number }, col: number, row: number) =>
    [rect.x + 1 + col * 14 + 6, rect.y + 1 + row * 14 + 6] as const;

  it("marks the threading with the highest shaft on top", () => {
    const layout = fullDraftLayout(draft);
    const image = renderFullDraft(draft);
    // End 1 is on shaft 1: the bottom row of the threading.
    expect(pixel(image, ...center(layout.threading, 0, 3))).toEqual(rgba(DRAFT_COLORS.mark));
    expect(pixel(image, ...center(layout.threading, 0, 0))).toEqual(rgba(DRAFT_COLORS.empty));
    // End 4 is on shaft 4: the top row.
    expect(pixel(image, ...center(layout.threading, 3, 0))).toEqual(rgba(DRAFT_COLORS.mark));
  });

  it("marks the tie-up and treadling", () => {
    const layout = fullDraftLayout(draft);
    const image = renderFullDraft(draft);
    // Treadle 1 lifts shafts 1 and 2 (the bottom two rows); treadle 4 lifts 1 and 4.
    expect(pixel(image, ...center(layout.tieup, 0, 3))).toEqual(rgba(DRAFT_COLORS.mark));
    expect(pixel(image, ...center(layout.tieup, 0, 2))).toEqual(rgba(DRAFT_COLORS.mark));
    expect(pixel(image, ...center(layout.tieup, 0, 0))).toEqual(rgba(DRAFT_COLORS.empty));
    expect(pixel(image, ...center(layout.tieup, 3, 0))).toEqual(rgba(DRAFT_COLORS.mark));
    // Pick 1 uses treadle 1, pick 4 treadle 4.
    expect(pixel(image, ...center(layout.treadling, 0, 0))).toEqual(rgba(DRAFT_COLORS.mark));
    expect(pixel(image, ...center(layout.treadling, 1, 0))).toEqual(rgba(DRAFT_COLORS.empty));
    expect(pixel(image, ...center(layout.treadling, 3, 3))).toEqual(rgba(DRAFT_COLORS.mark));
  });

  it("draws the drawdown in the cloth colors", () => {
    const layout = fullDraftLayout(draft);
    const image = renderFullDraft(draft);
    const colors = drawdownColors(draft);
    for (let j = 0; j < 24; j += 5) {
      for (let i = 0; i < 24; i += 3) expect(pixel(image, ...center(layout.drawdown, i, j))).toEqual(rgba(colors[j][i]));
    }
  });

  it("fills the gaps with the paper color, or the one given", () => {
    const image = renderFullDraft(draft);
    expect(pixel(image, 340, 5)).toEqual(rgba(DRAFT_COLORS.background));
    expect(pixel(image, 5, 60)).toEqual(rgba(DRAFT_COLORS.background));
    const white = renderFullDraft(draft, { background: "#FFFFFF", gapX: 0, gapY: 0, cellSize: 4 });
    expect(white.width).toBe(24 * 4 + 23 + 2 + 4 * 4 + 3 + 2);
    expect(pixel(white, white.width - 1, white.height - 1)).toEqual(rgba(DRAFT_COLORS.border));
    const roomy = renderFullDraft(draft, { background: "#FFFFFF", gapX: 20 });
    expect(pixel(roomy, 340, 5)).toEqual([255, 255, 255, 255]);
  });

  it("handles 8 shafts, 10 treadles and odd sizes", () => {
    const wide = { ...presetDraft("satin8", { ends: 9, picks: 3 }), treadles: 10, tieup: [...presetDraft("satin8").tieup, [], []] };
    const layout = fullDraftLayout(wide, { cellSize: 2 });
    expect(layout.tieup.width).toBe(10 * 2 + 9 + 2);
    expect(layout.threading.height).toBe(8 * 2 + 7 + 2);
    const image = renderFullDraft(wide, { cellSize: 2 });
    expect(image.data).toHaveLength(layout.width * layout.height * 4);
  });
});

describe("size limits", () => {
  const big = presetDraft("satin8", { ends: 400, picks: 400 });

  it("refuses cell sizes and gaps that make no sense", () => {
    expect(() => renderDrawdown(big, { cellSize: 0 })).toThrow("The cell size must be a whole number of at least 1.");
    expect(() => renderDrawdown(big, { cellSize: Number.NaN })).toThrow(RangeError);
    expect(() => renderFullDraft(big, { gapX: -1 })).toThrow("The gap must be a whole number of at least 0.");
    expect(() => renderFullDraft(big, { gapY: -1 })).toThrow("The gap must be a whole number of at least 0.");
  });

  it("refuses images over the pixel limit before allocating them", () => {
    expect(() => renderDrawdown(big, { cellSize: 64 })).toThrow(
      "This image would be too large to make. Choose a smaller cell size.",
    );
    expect(() => renderFullDraft(big, { cellSize: 64 })).toThrow(RangeError);
  });

  it("caps images at 4096 x 4096 pixels, the canvas limit on iPhone and iPad", () => {
    expect(MAX_IMAGE_PIXELS).toBe(4096 * 4096);
    // 400 ends at 11px is 4400 x 4400: fine on a desktop, blank on an iPhone.
    expect(() => renderDrawdown(big, { cellSize: 11 })).toThrow(RangeError);
  });

  it("caps each side at 32,767 pixels, however few pixels the image has", () => {
    expect(MAX_IMAGE_SIDE).toBe(32_767);
    const strip = setPicks(presetDraft("twill22", { ends: 400 }), 1);
    expect(strip.threading).toHaveLength(400);
    // 400 x 82 is 32,800 wide but only 2.7 million pixels.
    expect(() => renderDrawdown(strip, { cellSize: 82 })).toThrow("This image would be too large to make.");
    expect(largestCellSize(strip, { max: 100 })).toBe(81);
    expect(renderDrawdown(strip, { cellSize: 81 }).width).toBe(32_400);
  });

  it("finds the largest cell size that fits", () => {
    expect(largestCellSize(big)).toBe(10);
    expect(largestCellSize(big, { grid: true })).toBe(9);
    expect(largestCellSize(big, { full: true })).toBe(9);
    expect(largestCellSize(presetDraft("twill22"))).toBe(64);
    expect(largestCellSize(presetDraft("twill22"), { max: 20 })).toBe(20);
    for (const cell of [10, 9]) {
      const layout = fullDraftLayout(big, { cellSize: cell });
      expect(layout.width * layout.height <= MAX_IMAGE_PIXELS).toBe(cell === 9);
    }
    // The largest full draft of the largest drawdown is exactly 4096 wide.
    expect(fullDraftLayout(big, { cellSize: 9 })).toMatchObject({ width: 4096, height: 4088 });
  });

  it("can make every size it offers", () => {
    const cell = largestCellSize(big);
    const image = renderDrawdown(big, { cellSize: cell });
    expect([image.width, image.height]).toEqual([4000, 4000]);
    expect(() => renderFullDraft(big, { cellSize: largestCellSize(big, { full: true }) })).not.toThrow();
  });

  it("renders the 400 x 400 maximum", () => {
    const image = renderDrawdown(big, { cellSize: 2 });
    expect([image.width, image.height]).toEqual([800, 800]);
    expect(pixel(image, 0, 0)).toEqual(rgba(drawdownColors(big)[0][0]));
  });
});
