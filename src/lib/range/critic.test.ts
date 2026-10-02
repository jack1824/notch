import { describe, expect, it } from "vitest";
import { criticScopeLine, rangeCriticInput } from "./critic";
import { emptyCell, emptyLook, placeSketch, setCell } from "./looks";
import { sampleRangeLooks } from "./sample";
import { summarizeRange } from "./summary";

describe("rangeCriticInput", () => {
  const input = rangeCriticInput(sampleRangeLooks());

  it("gives the critic every look with its title and pieces", () => {
    expect(input.looks).toHaveLength(6);
    expect(input.looks[3]).toMatchObject({ no: 4, title: "Look 4, chore coat" });
    expect(input.looks[3].pieces.map((piece) => piece.slot)).toEqual(["top", "bottom", "outerwear"]);
    expect(input.looks[1].pieces[2]).toEqual({
      slot: "accessory",
      category: "Tool bag",
      length: null,
      color: { name: "Rust thread", hex: "#9A4A26" },
      fabric: "Offcuts",
      sketch_item_id: "sketch-tool-bag",
    });
  });

  it("gives the counted summary and what the rules found", () => {
    expect(input.summary).toMatchObject({ looks: 6, pieces: 16, sketches: 11 });
    expect(input.summary.slots).toEqual({ top: 4, bottom: 6, dress: 1, outerwear: 3, accessory: 2 });
    expect(input.summary.colors[0]).toEqual({ name: "Indigo", hex: "#2E3A87", percent: 56, looks: [1, 2, 3, 4, 5, 6] });
    expect(input.checks.map((check) => [check.area, check.level])).toEqual([
      ["silhouette", "warning"],
      ["gaps", "warning"],
      ["color", "note"],
      ["gaps", "note"],
    ]);
    expect(input.checks[1].finding).toMatch(/^Looks 1 to 3 have no outerwear/);
  });

  it("lists each sketch once, in look order, for the images", () => {
    // 16 pieces drawn from 11 sketches: the wide trouser, boxy shirt, chore coat and tool bag
    // repeat across looks.
    expect(input.sketch_item_ids).toHaveLength(11);
    expect(input.sketch_item_ids.slice(0, 3)).toEqual(["sketch-boxy-shirt", "sketch-wide-trouser", "sketch-work-tunic"]);
    const looks = setCell(setCell([emptyLook(), emptyLook()], 1, "top", { ...emptyCell(), sketch_item_id: "s1" }), 2, "top", {
      ...emptyCell(),
      sketch_item_id: "s1",
    });
    expect(rangeCriticInput(looks).sketch_item_ids).toEqual(["s1"]);
  });

  it("counts the same sketches it sends, however often a sketch is reused", () => {
    let looks = [emptyLook(), emptyLook()];
    looks = placeSketch(looks, 1, "top", "sk-1");
    looks = placeSketch(looks, 2, "top", "sk-1");
    const reused = rangeCriticInput(looks);
    expect(reused.sketch_item_ids).toEqual(["sk-1"]);
    expect(reused.summary.sketches).toBe(1);
    expect(criticScopeLine(summarizeRange(looks))).toBe("Read your 2 looks and 1 sketch.");
    expect(input.summary.sketches).toBe(input.sketch_item_ids.length);
  });

  it("names linked fabrics from the materials", () => {
    const looks = setCell([emptyLook()], 1, "top", { ...emptyCell(), category: "Shirt", fabric: "Old", material_id: "m1" });
    const piece = rangeCriticInput(looks, { materials: [{ id: "m1", name: "Kora cotton" }] }).looks[0].pieces[0];
    expect(piece.fabric).toBe("Kora cotton");
  });

  it("is plain JSON", () => {
    expect(JSON.parse(JSON.stringify(input))).toEqual(input);
  });

  it("handles an empty plan", () => {
    expect(rangeCriticInput([])).toMatchObject({ looks: [], checks: [], sketch_item_ids: [] });
  });
});

describe("criticScopeLine", () => {
  it("reads as the mockup's panel (RangePlanner.dc.html:64)", () => {
    expect(criticScopeLine(summarizeRange(sampleRangeLooks()))).toBe("Read your 6 looks and 11 sketches.");
  });

  it("handles one look and no sketches", () => {
    const looks = setCell([emptyLook()], 1, "top", { ...emptyCell(), category: "Shirt", sketch_item_id: "s1" });
    expect(criticScopeLine(summarizeRange(looks))).toBe("Read your 1 look and 1 sketch.");
    expect(criticScopeLine(summarizeRange([emptyLook(), emptyLook()]))).toBe("Read your 2 looks.");
  });
});
