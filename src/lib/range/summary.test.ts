import { describe, expect, it } from "vitest";
import { emptyCell, emptyLook, setCell } from "./looks";
import { sampleRangeLooks } from "./sample";
import { colorLine, fabricLine, lengthLine, piecesLine, summarizeRange } from "./summary";

describe("summarizeRange on the mockup's grid (RangePlanner.dc.html:91-98)", () => {
  const summary = summarizeRange(sampleRangeLooks());

  it("counts looks, pieces and sketches", () => {
    expect(summary.looks).toBe(6);
    expect(summary.filledLooks).toBe(6);
    expect(summary.pieces).toBe(16);
    // "Read your 6 looks and 11 sketches" (:64): 16 pieces drawn from 11 sketches.
    expect(summary.sketches).toBe(11);
    // The mockup types "17 pieces across 6 looks" (:58); its grid holds 16.
    expect(piecesLine(summary)).toBe("16 pieces across 6 looks");
  });

  it("counts pieces per slot with their looks", () => {
    expect(summary.slots.top).toEqual({ count: 4, looks: [1, 2, 4, 5] });
    expect(summary.slots.bottom).toEqual({ count: 6, looks: [1, 2, 3, 4, 5, 6] });
    expect(summary.slots.dress).toEqual({ count: 1, looks: [3] });
    expect(summary.slots.outerwear).toEqual({ count: 3, looks: [4, 5, 6] });
    expect(summary.slots.accessory).toEqual({ count: 2, looks: [2, 6] });
  });

  it("counts categories, most used first", () => {
    expect(summary.categories.slice(0, 4)).toEqual([
      { category: "Wide trouser", count: 3, looks: [1, 3, 5] },
      { category: "Boxy shirt", count: 2, looks: [1, 4] },
      { category: "Tool bag", count: 2, looks: [2, 6] },
      { category: "Chore coat", count: 2, looks: [4, 6] },
    ]);
    expect(summary.categories).toHaveLength(11);
    expect(summary.categories.reduce((sum, row) => sum + row.count, 0)).toBe(16);
  });

  it("counts lengths per piece, shortest first, accessories left out", () => {
    // The mockup types "Hip 3 | Knee 1 | Ankle 5" (:56); its grid holds these.
    expect(lengthLine(summary)).toBe("Hip 7  |  Knee 1  |  Ankle 6");
    expect(summary.lookEnds.map((entry) => entry.end)).toEqual(Array(6).fill("ankle"));
    expect(summary.missing.length.count).toBe(0);
  });

  it("spreads the colors over the pieces, adding up to 100", () => {
    // The mockup types "Indigo 58% | Faded denim 24% | Unbleached 10% | Rust 8%" (:57).
    expect(colorLine(summary)).toBe("Indigo 56%  |  Faded denim 25%  |  Rust thread 13%  |  Unbleached 6%");
    expect(summary.colors[0]).toEqual({
      color: { name: "Indigo", hex: "#2E3A87" },
      count: 9,
      percent: 56,
      looks: [1, 2, 3, 4, 5, 6],
    });
    expect(summary.colors.find((share) => share.color.name === "Unbleached")?.looks).toEqual([5]);
    expect(summary.colors.reduce((sum, share) => sum + share.percent, 0)).toBe(100);
  });

  it("spreads the fabrics over the pieces", () => {
    expect(fabricLine(summary)).toBe(
      "Denim 63%  |  Offcuts 13%  |  Denim 10oz 6%  |  Chambray 6%  |  Unbleached 6%  |  Rust stitch 6%",
    );
    expect(summary.fabrics[0]).toMatchObject({ fabric: "Denim", material_id: null, count: 10 });
  });
});

describe("summarizeRange edge cases", () => {
  it("is all zeros for no looks", () => {
    const summary = summarizeRange([]);
    expect(summary).toMatchObject({ looks: 0, filledLooks: 0, pieces: 0, sketches: 0 });
    expect(summary.colors).toEqual([]);
    expect(lengthLine(summary)).toBe("");
    expect(colorLine(summary)).toBe("");
    expect(piecesLine(summary)).toBe("0 pieces across 0 looks");
  });

  it("counts empty looks but not their pieces", () => {
    const summary = summarizeRange([emptyLook(), emptyLook()]);
    expect(summary.looks).toBe(2);
    expect(summary.filledLooks).toBe(0);
    expect(summary.lookEnds).toEqual([]);
  });

  it("counts each sketch once however many cells show it", () => {
    let looks = [emptyLook(), emptyLook(), emptyLook()];
    looks = setCell(looks, 1, "top", { ...emptyCell(), category: "Shirt", sketch_item_id: "s1" });
    looks = setCell(looks, 2, "top", { ...emptyCell(), category: "Shirt", sketch_item_id: "s1" });
    looks = setCell(looks, 3, "bottom", { ...emptyCell(), category: "Pant", sketch_item_id: "s2" });
    looks = setCell(looks, 3, "top", { ...emptyCell(), category: "Vest" });
    const summary = summarizeRange(looks);
    expect(summary.pieces).toBe(4);
    expect(summary.sketches).toBe(2);
  });

  it("handles a single piece", () => {
    const looks = setCell([emptyLook()], 1, "dress", {
      ...emptyCell(),
      category: "Slip dress",
      length: "midi",
      color: { name: "Moss", hex: "#2F3B2C" },
    });
    const summary = summarizeRange(looks);
    expect(piecesLine(summary)).toBe("1 piece across 1 look");
    expect(colorLine(summary)).toBe("Moss 100%");
    expect(summary.missing.fabric).toEqual({ count: 1, looks: [1] });
  });

  it("groups colors by hex and categories without regard to case or spacing", () => {
    let looks = [emptyLook(), emptyLook()];
    looks = setCell(looks, 1, "top", { ...emptyCell(), category: "Wide  Trouser", color: { name: "Indigo", hex: "#2e3a87" } });
    looks = setCell(looks, 2, "top", { ...emptyCell(), category: "wide trouser", color: { name: "Deep indigo", hex: "#2E3A87" } });
    const summary = summarizeRange(looks);
    expect(summary.colors).toHaveLength(1);
    expect(summary.colors[0].color.name).toBe("Indigo");
    expect(summary.categories).toEqual([{ category: "Wide Trouser", count: 2, looks: [1, 2] }]);
  });

  it("counts pieces missing a length, color or fabric (accessories need no length)", () => {
    let looks = [emptyLook(), emptyLook()];
    looks = setCell(looks, 1, "top", { ...emptyCell(), category: "Shirt" });
    looks = setCell(looks, 2, "accessory", { ...emptyCell(), category: "Bag" });
    const { missing } = summarizeRange(looks);
    expect(missing.length).toEqual({ count: 1, looks: [1] });
    expect(missing.color).toEqual({ count: 2, looks: [1, 2] });
    expect(missing.fabric).toEqual({ count: 2, looks: [1, 2] });
  });

  it("names linked fabrics from the materials and groups them by row", () => {
    let looks = [emptyLook(), emptyLook()];
    looks = setCell(looks, 1, "top", { ...emptyCell(), category: "Shirt", fabric: "Old name", material_id: "m1" });
    looks = setCell(looks, 2, "top", { ...emptyCell(), category: "Shirt", fabric: "Khadi", material_id: "m1" });
    looks = setCell(looks, 2, "bottom", { ...emptyCell(), category: "Pant", fabric: "Khadi", material_id: "gone" });
    const summary = summarizeRange(looks, { materials: [{ id: "m1", name: "Handloom khadi" }] });
    expect(summary.fabrics).toEqual([
      { fabric: "Handloom khadi", material_id: "m1", count: 2, percent: 67, looks: [1, 2] },
      { fabric: "Khadi", material_id: null, count: 1, percent: 33, looks: [2] },
    ]);
  });

  it("handles the largest plan", () => {
    const looks = Array.from({ length: 40 }, () => sampleRangeLooks()[3]);
    const summary = summarizeRange(looks);
    expect(summary.pieces).toBe(120);
    expect(summary.slots.outerwear.looks).toHaveLength(40);
    expect(summary.colors.reduce((sum, share) => sum + share.percent, 0)).toBe(100);
  });
});
