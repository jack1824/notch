import { describe, expect, it } from "vitest";
import {
  addLook,
  emptyCell,
  emptyLook,
  isEmptyLook,
  listedLooks,
  lookEnd,
  lookTitle,
  MAX_LOOKS,
  MAX_TEXT,
  moveLook,
  newRangePlan,
  placeSketch,
  rangePieces,
  rangeSketchIds,
  removeLook,
  renumberedLook,
  sanitizeLooks,
  setCell,
  setLookName,
} from "./looks";
import { sampleRangeLooks } from "./sample";
import type { RangeCell } from "./types";

const NOW = "2026-10-02T10:00:00+05:30";

function cell(category: string, extra: Partial<RangeCell> = {}): RangeCell {
  return { ...emptyCell(), category, ...extra };
}

describe("newRangePlan", () => {
  it("starts with the project's planned looks, all empty", () => {
    const plan = newRangePlan("p1", 6, NOW);
    expect(plan.project_id).toBe("p1");
    expect(plan.updated_at).toBe(NOW);
    expect(plan.looks).toHaveLength(6);
    expect(plan.looks.every(isEmptyLook)).toBe(true);
  });

  it("starts with one look without a count, and keeps the count in range", () => {
    expect(newRangePlan("p1", null, NOW).looks).toHaveLength(1);
    expect(newRangePlan("p1", 0, NOW).looks).toHaveLength(0);
    expect(newRangePlan("p1", -3, NOW).looks).toHaveLength(0);
    expect(newRangePlan("p1", 4.7, NOW).looks).toHaveLength(4);
    expect(newRangePlan("p1", 10_000, NOW).looks).toHaveLength(MAX_LOOKS);
    expect(newRangePlan("p1", Number.NaN, NOW).looks).toHaveLength(1);
  });

  it("gives every look its own cells", () => {
    const { looks } = newRangePlan("p1", 2, NOW);
    looks[0].cells.top = cell("Shirt");
    expect(looks[1].cells.top).toBeNull();
  });
});

describe("the mockup's grid", () => {
  const looks = sampleRangeLooks();

  it("has six looks and 16 pieces (RangePlanner.dc.html:92-97)", () => {
    expect(looks).toHaveLength(6);
    expect(rangePieces(looks)).toHaveLength(16);
  });

  it("titles look 4 as the Fit Log does (FitLog.dc.html:44)", () => {
    expect(lookTitle(looks[3], 4)).toBe("Look 4, chore coat");
    expect(lookTitle(looks[2], 3)).toBe("Look 3, apron dress");
    expect(lookTitle(looks[0], 1)).toBe("Look 1, boxy shirt");
  });

  it("ends every look at the ankle, the trouser under the apron dress included", () => {
    expect(looks.map(lookEnd)).toEqual(["ankle", "ankle", "ankle", "ankle", "ankle", "ankle"]);
  });
});

describe("lookTitle", () => {
  it("prefers the look's own name", () => {
    const look = { ...emptyLook(), name: "the rain dress" };
    look.cells.dress = cell("Wrap dress");
    expect(lookTitle(look, 3)).toBe("Look 3, the rain dress");
  });

  it("keeps capitals that are not just the first letter", () => {
    const look = emptyLook();
    look.cells.top = cell("CB-seamed shirt");
    expect(lookTitle(look, 2)).toBe("Look 2, CB-seamed shirt");
  });

  it("is just the number for an empty or unnamed look", () => {
    expect(lookTitle(emptyLook(), 6)).toBe("Look 6");
    const look = emptyLook();
    look.cells.top = cell("  ");
    expect(lookTitle(look, 1)).toBe("Look 1");
  });
});

describe("lookEnd", () => {
  it("is the longest length, coats included, and null without lengths", () => {
    const look = emptyLook();
    expect(lookEnd(look)).toBeNull();
    look.cells.accessory = cell("Bag");
    expect(lookEnd(look)).toBeNull();
    look.cells.top = cell("Shirt", { length: "hip" });
    look.cells.outerwear = cell("Duster", { length: "floor" });
    look.cells.bottom = cell("Skirt", { length: "midi" });
    expect(lookEnd(look)).toBe("floor");
  });
});

describe("edits", () => {
  it("adds looks up to the limit", () => {
    expect(addLook([])).toHaveLength(1);
    const full = Array.from({ length: MAX_LOOKS }, emptyLook);
    expect(addLook(full)).toHaveLength(MAX_LOOKS);
  });

  it("removes a look and renumbers the ones after it", () => {
    const looks = sampleRangeLooks();
    const { looks: next, renumbering } = removeLook(looks, 2);
    expect(next).toHaveLength(5);
    expect(next[1]).toBe(looks[2]);
    expect(renumbering).toEqual([
      { from: 2, to: null },
      { from: 3, to: 2 },
      { from: 4, to: 3 },
      { from: 5, to: 4 },
      { from: 6, to: 5 },
    ]);
    expect(renumberedLook(1, renumbering)).toBe(1);
    expect(renumberedLook(2, renumbering)).toBeNull();
    expect(renumberedLook(6, renumbering)).toBe(5);
  });

  it("removing the last look renumbers nothing else", () => {
    const { looks, renumbering } = removeLook(sampleRangeLooks(), 6);
    expect(looks).toHaveLength(5);
    expect(renumbering).toEqual([{ from: 6, to: null }]);
  });

  it("ignores a look number outside the plan", () => {
    const looks = sampleRangeLooks();
    for (const no of [0, 7, 1.5, Number.NaN]) {
      expect(removeLook(looks, no)).toEqual({ looks, renumbering: [] });
      expect(setCell(looks, no, "top", null)).toEqual(looks);
    }
  });

  it("moves a look and lists every number that changed", () => {
    const looks = sampleRangeLooks();
    const { looks: next, renumbering } = moveLook(looks, 1, 3);
    expect(next.map((look) => lookTitle(look, 0))).toEqual(
      [looks[1], looks[2], looks[0], looks[3], looks[4], looks[5]].map((look) => lookTitle(look, 0)),
    );
    expect(renumbering).toEqual([
      { from: 2, to: 1 },
      { from: 3, to: 2 },
      { from: 1, to: 3 },
    ]);
    expect(moveLook(looks, 6, 1).renumbering).toHaveLength(6);
    expect(moveLook(looks, 2, 2).renumbering).toEqual([]);
    expect(moveLook(looks, 1, 9).renumbering).toEqual([]);
  });

  it("fills and clears a cell without touching the input", () => {
    const looks = sampleRangeLooks();
    const filled = setCell(looks, 1, "outerwear", cell("  Chore coat  ", { length: "hip" }));
    expect(filled[0].cells.outerwear?.category).toBe("Chore coat");
    expect(looks[0].cells.outerwear).toBeNull();
    expect(filled[1]).toBe(looks[1]);
    const cleared = setCell(filled, 1, "outerwear", null);
    expect(cleared[0].cells.outerwear).toBeNull();
  });

  it("drops a sketch into a filled or an empty cell", () => {
    const looks = sampleRangeLooks();
    const onPiece = placeSketch(looks, 3, "bottom", "new-sketch");
    expect(onPiece[2].cells.bottom).toMatchObject({ category: "Wide trouser", length: "ankle", sketch_item_id: "new-sketch" });
    const onEmpty = placeSketch(looks, 1, "outerwear", "coat-sketch");
    expect(onEmpty[0].cells.outerwear).toEqual({ ...emptyCell(), sketch_item_id: "coat-sketch" });
    expect(looks[0].cells.outerwear).toBeNull();
    expect(placeSketch(looks, 9, "top", "x")).toEqual(looks);
  });

  it("names and unnames a look", () => {
    const looks = setLookName([emptyLook()], 1, "  the rain dress ");
    expect(looks[0].name).toBe("the rain dress");
    expect(setLookName(looks, 1, "   ")[0].name).toBeNull();
    expect(setLookName(looks, 1, "x".repeat(500))[0].name).toHaveLength(MAX_TEXT.name);
  });
});

describe("sanitizeLooks", () => {
  it("keeps good data as it is", () => {
    const looks = sampleRangeLooks();
    expect(sanitizeLooks(JSON.parse(JSON.stringify(looks)))).toEqual(looks);
  });

  it("turns anything that is not a list into no looks", () => {
    for (const raw of [null, undefined, "looks", 4, {}]) expect(sanitizeLooks(raw)).toEqual([]);
  });

  it("repairs bad looks and cells", () => {
    const [look, broken] = sanitizeLooks([
      {
        name: 7,
        cells: {
          top: { category: "  Shirt ", length: "waist", color: { name: "Indigo", hex: "#2e3a87" }, fabric: "", material_id: "" },
          bottom: "trouser",
          dress: { category: "Dress", color: { name: "Bad", hex: "red" }, sketch_item_id: "item-1" },
          extra: { category: "Hat" },
        },
      },
      "not a look",
    ]);
    expect(look.name).toBeNull();
    expect(look.cells.top).toEqual({
      sketch_item_id: null,
      category: "Shirt",
      length: null,
      color: { name: "Indigo", hex: "#2E3A87" },
      fabric: null,
      material_id: null,
    });
    expect(look.cells.bottom).toBeNull();
    expect(look.cells.dress?.color).toBeNull();
    expect(look.cells.dress?.sketch_item_id).toBe("item-1");
    expect(Object.keys(look.cells)).toEqual(["top", "bottom", "dress", "outerwear", "accessory"]);
    expect(isEmptyLook(broken)).toBe(true);
  });

  it("names a color by its hex when it has no name, and cuts long text", () => {
    const [look] = sanitizeLooks([
      { cells: { top: { category: "x".repeat(200), color: { hex: "#aabbcc" }, fabric: "f".repeat(300) } } },
    ]);
    expect(look.cells.top?.color).toEqual({ name: "#AABBCC", hex: "#AABBCC" });
    expect(look.cells.top?.category).toHaveLength(MAX_TEXT.category);
    expect(look.cells.top?.fabric).toHaveLength(MAX_TEXT.fabric);
  });

  it("stops at the look limit", () => {
    expect(sanitizeLooks(Array.from({ length: 1000 }, () => ({})))).toHaveLength(MAX_LOOKS);
  });
});

describe("rangeSketchIds", () => {
  it("lists each sketch once, in look and slot order", () => {
    const ids = rangeSketchIds(sampleRangeLooks());
    expect(ids).toHaveLength(11);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.slice(0, 2)).toEqual(["sketch-boxy-shirt", "sketch-wide-trouser"]);
    expect(rangeSketchIds([])).toEqual([]);
    expect(rangeSketchIds([emptyLook()])).toEqual([]);
  });
});

describe("listedLooks", () => {
  it("lists the plan's looks, then higher looks that have data", () => {
    expect(listedLooks(6, [])).toEqual([1, 2, 3, 4, 5, 6]);
    expect(listedLooks(6, [2, 8, 8, 11])).toEqual([1, 2, 3, 4, 5, 6, 8, 11]);
    expect(listedLooks(0, [3, 1])).toEqual([1, 3]);
    expect(listedLooks(0, [])).toEqual([]);
  });

  it("treats a count that is not a finite number as 0, and ignores bad look numbers", () => {
    expect(listedLooks(Number.NaN, [1, 2])).toEqual([1, 2]);
    expect(listedLooks(Number.POSITIVE_INFINITY, [4])).toEqual([4]);
    expect(listedLooks(-3, [2])).toEqual([2]);
    expect(listedLooks(2.7, [])).toEqual([1, 2]);
    expect(listedLooks(1, [Number.NaN, 0, -1, 2.5, 3])).toEqual([1, 3]);
  });

  it("adds one row for a stray huge look number, not millions", () => {
    expect(listedLooks(6, [1e9])).toEqual([1, 2, 3, 4, 5, 6, 1e9]);
    expect(listedLooks(1e9, [])).toHaveLength(MAX_LOOKS);
  });
});
