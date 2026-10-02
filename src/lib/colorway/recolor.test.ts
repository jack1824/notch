import { describe, expect, it } from "vitest";
import { extractColors } from "./quantize";
import { recolor } from "./recolor";
import { countHexes, flowerPrint, GREY, KHADI, MADDER, paintImage } from "./test-images";

// Night indigo's colors for the flower (Colorways.dc.html:94): ground, petals, leaf.
const NIGHT = [{ hex: "#1F2754" }, { hex: "#E6DCC8" }, { hex: "#6C7FA8" }];

describe("recolor", () => {
  it("moves every pixel from its source color to the target, keeping the design", () => {
    const print = flowerPrint();
    const colors = extractColors(print);
    const out = recolor(print, colors, NIGHT);
    expect(Object.fromEntries(countHexes(out))).toEqual({ "#1F2754": 60, "#E6DCC8": 30, "#6C7FA8": 10 });
    // The same pixels change: the top-left corner was ground, the bottom row was the leaf.
    expect([...out.data.slice(0, 4)]).toEqual([0x1f, 0x27, 0x54, 255]);
    expect([...out.data.slice(9 * 40, 9 * 40 + 4)]).toEqual([0x6c, 0x7f, 0xa8, 255]);
    expect(out.width).toBe(10);
    expect(out.height).toBe(10);
  });

  it("never changes the input, and the identity mapping gives the same pixels", () => {
    const print = flowerPrint();
    const before = new Uint8ClampedArray(print.data);
    const colors = extractColors(print);
    const same = recolor(print, colors, colors);
    expect(print.data).toEqual(before);
    expect(same.data).toEqual(before);
    expect(same.data).not.toBe(print.data);
  });

  it("keeps alpha, and leaves fully transparent pixels exactly as they were", () => {
    const motif = paintImage(3, 1, (x) => (x === 0 ? null : MADDER));
    motif.data.set([12, 34, 56, 0], 0);
    motif.data[7] = 128;
    const out = recolor(motif, [{ hex: MADDER }], [{ hex: "#2E3A87" }]);
    expect([...out.data]).toEqual([12, 34, 56, 0, 0x2e, 0x3a, 0x87, 128, 0x2e, 0x3a, 0x87, 255]);
  });

  it("maps off colors to their nearest source: flat paints them, keepTexture shifts them", () => {
    // A scanned khadi: one pixel a little darker than the ground.
    const scan = paintImage(2, 1, () => KHADI);
    scan.data.set([0xe6 - 6, 0xdc - 6, 0xc8 - 6], 4);
    const sources = [{ hex: KHADI }, { hex: MADDER }];
    const targets = [{ hex: "#1F2754" }, { hex: "#C9A227" }];
    expect([...recolor(scan, sources, targets).data.slice(4, 7)]).toEqual([0x1f, 0x27, 0x54]);
    expect([...recolor(scan, sources, targets, { keepTexture: true }).data.slice(4, 7)]).toEqual([0x1f - 6, 0x27 - 6, 0x54 - 6]);
    // Shifting past white clamps.
    const light = recolor(paintImage(1, 1, () => "#F0F0F0"), [{ hex: "#E0E0E0" }], [{ hex: "#FAFAFA" }], { keepTexture: true });
    expect([...light.data.slice(0, 3)]).toEqual([255, 255, 255]);
  });

  it("copies the image when there is nothing to map, and rejects mismatched lists", () => {
    const print = flowerPrint();
    expect(recolor(print, [], []).data).toEqual(print.data);
    expect(() => recolor(print, [{ hex: KHADI }], [])).toThrow(/one target/);
    expect(() => recolor(print, [{ hex: KHADI }], [{ hex: "khadi" }])).toThrow();
    expect(recolor(paintImage(0, 0, () => null), [{ hex: KHADI }], [{ hex: GREY }]).data).toHaveLength(0);
  });

  it("recolors a photo-like image with many colors to the targets only", () => {
    // 300 x 300 with 90,000 distinct colors: past the exact cache, into the bins.
    const photo = paintImage(300, 300, (x, y) => `#${[x % 256, y % 256, (x + y) % 256].map((v) => v.toString(16).padStart(2, "0")).join("")}`);
    const colors = extractColors(photo, 4);
    const targets = [{ hex: "#1F2754" }, { hex: "#E6DCC8" }, { hex: "#C9A227" }, { hex: "#6C7FA8" }];
    const out = recolor(photo, colors, targets);
    expect([...countHexes(out).keys()].every((hex) => targets.some((target) => target.hex === hex))).toBe(true);
  });
});
