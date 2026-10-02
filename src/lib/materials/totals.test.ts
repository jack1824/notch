import { describe, expect, it } from "vitest";
import { removeLook } from "../range/looks";
import { sampleRangeLooks } from "../range/sample";
import {
  bomForLook,
  collectionTotal,
  fabricChoices,
  formatAmount,
  formatQty,
  highestLook,
  lineCost,
  lookQuantities,
  lookTotal,
  materialNotes,
  materialRow,
  qtyForLook,
  renumberQtyPerLook,
  sanitizeQtyPerLook,
  setQtyForLook,
  totalCost,
  totalQty,
} from "./totals";
import type { Material } from "./types";

// Kabir's fabrics and trims for the six looks of RangePlanner.dc.html. There is no mockup
// for the tracker, so the prices and quantities are made up for the sums; "[Supplier]" stays
// a placeholder (docs/mockups/README-v2.md).

function material(over: Partial<Material> & Pick<Material, "id" | "name">): Material {
  return {
    owner_id: "kabir",
    project_id: "indigo",
    kind: "fabric",
    swatch_item_id: null,
    supplier: null,
    city: null,
    unit_price: null,
    unit: "m",
    qty_per_look: {},
    notes: null,
    ...over,
  };
}

const denim = material({
  id: "denim",
  name: "Denim 10oz",
  notes: "Indigo-dyed, 58 in width",
  supplier: "[Supplier]",
  city: "Chennai",
  unit_price: 420,
  qty_per_look: { "1": 2.4, "2": 2.8, "3": 3.1, "4": 4.2, "5": 3.6, "6": 4.5 },
});
const chambray = material({ id: "chambray", name: "Chambray", unit_price: 310, qty_per_look: { "4": 1.6 } });
const buttons = material({
  id: "buttons",
  kind: "trim",
  name: "Horn buttons, 20 mm",
  unit: "piece",
  unit_price: 12.5,
  qty_per_look: { "1": 8, "4": 8, "5": 10 },
});
const snaps = material({ id: "snaps", kind: "trim", name: "Snap buttons", unit: "card", unit_price: 85, qty_per_look: { "2": 1, "6": 1 } });
const tape = material({ id: "tape", kind: "trim", name: "Cotton tape", qty_per_look: { "2": 1.5, "6": 1.5 } });
const twill = material({ id: "twill", name: "Indigo twill", unit_price: 380 });

const ALL = [denim, chambray, buttons, snaps, tape, twill];

describe("a row", () => {
  it("totals its quantity and cost", () => {
    expect(materialRow(denim)).toMatchObject({ totalQty: 20.6, totalCost: 8652 });
    expect(lookQuantities(denim).map((entry) => entry.look_no)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(totalQty(buttons)).toBe(26);
    expect(totalCost(buttons)).toBe(325);
  });

  it("has no cost without a price, and nothing for no looks", () => {
    expect(totalCost(tape)).toBeNull();
    expect(totalQty(tape)).toBe(3);
    expect(totalQty(twill)).toBe(0);
    expect(totalCost(twill)).toBe(0);
    expect(lineCost(tape, 2)).toBeNull();
    expect(lineCost(denim, 0)).toBe(0);
  });

  it("reads a look's quantity, 0 when it is not used", () => {
    expect(qtyForLook(denim, 4)).toBe(4.2);
    expect(qtyForLook(chambray, 1)).toBe(0);
    expect(qtyForLook(denim, 99)).toBe(0);
  });

  it("drops float noise", () => {
    const thin = material({ id: "t", name: "Thin", unit_price: 0.1, qty_per_look: { "1": 0.1, "2": 0.2 } });
    expect(totalQty(thin)).toBe(0.3);
    expect(totalCost(thin)).toBe(0.03);
  });

  it("makes a row's cost the sum of its looks, rounded once per look", () => {
    const odd = material({ id: "o", name: "Odd", unit_price: 0.015, qty_per_look: { "1": 1, "2": 1 } });
    expect(totalCost(odd)).toBe(0.04);
    expect(lookTotal([odd], 1).cost + lookTotal([odd], 2).cost).toBe(0.04);
  });

  it("handles huge numbers", () => {
    const bulk = material({ id: "b", name: "Bulk", unit_price: 1_000_000, qty_per_look: { "1": 10_000 } });
    expect(totalCost(bulk)).toBe(10_000_000_000);
  });
});

describe("a row with a null qty_per_look", () => {
  // The column is jsonb with no "not null" in docs/DATA_MODEL.md, so a row can come back null.
  const blank = { ...denim, qty_per_look: null as unknown as Material["qty_per_look"] };

  it("reads as no looks everywhere, without throwing", () => {
    expect(qtyForLook(blank, 1)).toBe(0);
    expect(lookQuantities(blank)).toEqual([]);
    expect(lookTotal([blank], 1).lines).toEqual([]);
    expect(collectionTotal([blank], 2)).toMatchObject({ cost: 0, unpriced: 0, quantities: {} });
    expect(collectionTotal([blank], 2).looks).toHaveLength(2);
    expect(bomForLook([blank], 1)).toEqual([]);
    expect(materialNotes(blank, 6)[0].id).toBe("unused");
  });

  it("can be filled in", () => {
    expect(setQtyForLook(blank, 2, 1.5).qty_per_look).toEqual({ "2": 1.5 });
  });
});

describe("sanitizeQtyPerLook", () => {
  it("keeps look numbers with quantities above 0", () => {
    expect(sanitizeQtyPerLook({ "1": 2.5, "0": 1, "-2": 1, "1.5": 1, abc: 1, "3": 0, "4": -1, "5": "2", "6": Number.NaN, "7": 1.23456 })).toEqual({
      "1": 2.5,
      "7": 1.235,
    });
  });

  it("gives nothing for data that is not an object", () => {
    for (const raw of [null, undefined, 3, "x", [1, 2]]) expect(sanitizeQtyPerLook(raw)).toEqual({});
  });
});

describe("lookTotal", () => {
  it("sums look 4", () => {
    const look4 = lookTotal(ALL, 4);
    expect(look4.lines.map((line) => line.name)).toEqual(["Denim 10oz", "Chambray", "Horn buttons, 20 mm"]);
    expect(look4.cost).toBe(1764 + 496 + 100);
    expect(look4.unpriced).toBe(0);
    expect(look4.quantities).toEqual({ m: 5.8, piece: 8 });
  });

  it("counts unpriced lines apart", () => {
    const look2 = lookTotal(ALL, 2);
    expect(look2.cost).toBe(1176 + 85);
    expect(look2.unpriced).toBe(1);
    expect(look2.quantities).toEqual({ m: 4.3, card: 1 });
  });

  it("is empty for a look nothing uses", () => {
    expect(lookTotal(ALL, 9)).toEqual({ look_no: 9, lines: [], cost: 0, unpriced: 0, quantities: {} });
    expect(lookTotal([], 1).lines).toEqual([]);
  });
});

describe("collectionTotal", () => {
  const total = collectionTotal(ALL, 6);

  it("totals the collection by kind and unit", () => {
    expect(total.cost).toBe(9643);
    expect(total.byKind).toEqual({ fabric: { rows: 3, cost: 9148 }, trim: { rows: 3, cost: 495 } });
    expect(total.unpriced).toBe(1);
    expect(total.quantities).toEqual({ m: 25.2, piece: 26, card: 2 });
  });

  it("gives every look a total, and they add up to the collection", () => {
    expect(total.looks.map((look) => look.look_no)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(total.looks.reduce((sum, look) => sum + look.cost, 0)).toBe(total.cost);
  });

  it("reaches past the plan to the looks a material uses", () => {
    const extra = setQtyForLook(chambray, 8, 1);
    expect(highestLook([extra])).toBe(8);
    expect(collectionTotal([extra], 6).looks.map((look) => look.look_no)).toEqual([1, 2, 3, 4, 5, 6, 8]);
    expect(collectionTotal([], 3).looks.map((look) => look.cost)).toEqual([0, 0, 0]);
    expect(collectionTotal([])).toMatchObject({ cost: 0, unpriced: 0, looks: [], quantities: {} });
  });

  it("still totals the looks used when the look count is not a number", () => {
    for (const count of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      const looks = collectionTotal([chambray], count).looks;
      expect(looks.map((look) => [look.look_no, look.cost])).toEqual([[4, 496]]);
    }
  });

  it("adds one look for a stray huge look number", () => {
    const stray = material({ id: "s", name: "Stray", unit_price: 10, qty_per_look: { "1": 1, "1000000000": 2 } });
    const total = collectionTotal([stray], 2);
    expect(total.looks.map((look) => look.look_no)).toEqual([1, 2, 1e9]);
    expect(total.cost).toBe(30);
  });
});

describe("edits", () => {
  it("sets and clears a look's quantity", () => {
    expect(setQtyForLook(chambray, 2, 0.75).qty_per_look).toEqual({ "2": 0.75, "4": 1.6 });
    expect(setQtyForLook(chambray, 4, 0).qty_per_look).toEqual({});
    expect(setQtyForLook(chambray, 4, null).qty_per_look).toEqual({});
    expect(setQtyForLook(chambray, 4, -1).qty_per_look).toEqual({});
    expect(setQtyForLook(chambray, 0, 2)).toBe(chambray);
    expect(chambray.qty_per_look).toEqual({ "4": 1.6 });
  });

  it("follows the range plan when a look is removed", () => {
    const { renumbering } = removeLook(sampleRangeLooks(), 2);
    const { material: moved, dropped } = renumberQtyPerLook(denim, renumbering);
    expect(moved.qty_per_look).toEqual({ "1": 2.4, "2": 3.1, "3": 4.2, "4": 3.6, "5": 4.5 });
    expect(dropped).toEqual([{ look_no: 2, qty: 2.8 }]);
    expect(renumberQtyPerLook(chambray, []).material.qty_per_look).toEqual({ "4": 1.6 });
  });
});

describe("formatting", () => {
  it("prints quantities with their unit", () => {
    expect(formatQty(2.8, "m")).toBe("2.8 m");
    expect(formatQty(1, "piece")).toBe("1 piece");
    expect(formatQty(6, "piece")).toBe("6 pieces");
    expect(formatQty(1, "card")).toBe("1 card");
    expect(formatQty(0.1 + 0.2, "m")).toBe("0.3 m");
  });

  it("prints amounts with Indian grouping and paise only when there are any", () => {
    expect(formatAmount(9643)).toBe("9,643");
    expect(formatAmount(150000)).toBe("1,50,000");
    expect(formatAmount(12.5)).toBe("12.50");
    expect(formatAmount(0)).toBe("0");
  });
});

describe("materialNotes", () => {
  it("says what a row still needs", () => {
    expect(materialNotes(twill, 6)).toEqual([
      { id: "unused", message: "No look uses this yet. Add a quantity for each look that does." },
    ]);
    expect(materialNotes(tape, 6)).toEqual([
      { id: "unpriced", message: "No price yet. Add the price per metre to count it in the cost." },
    ]);
    expect(materialNotes(denim, 6)).toEqual([]);
  });

  it("notes quantities for looks the range plan does not have", () => {
    expect(materialNotes(denim, 4)).toEqual([
      {
        id: "outside_range",
        message: "The range plan has 4 looks, but this has a quantity for looks 5 and 6. Move it to a look in the plan or clear it.",
      },
    ]);
    expect(materialNotes(denim, null)).toEqual([]);
    expect(materialNotes({ ...snaps, unit_price: null }, 6)[0].message).toBe(
      "No price yet. Add the price per card to count it in the cost.",
    );
  });
});

describe("fabricChoices", () => {
  it("offers the fabrics by name, for a range plan cell", () => {
    expect(fabricChoices(ALL)).toEqual([
      { material_id: "chambray", name: "Chambray" },
      { material_id: "denim", name: "Denim 10oz" },
      { material_id: "twill", name: "Indigo twill" },
    ]);
    expect(fabricChoices([buttons, material({ id: "blank", name: "  " })])).toEqual([]);
  });
});

describe("bomForLook", () => {
  it("gives look 4's tech pack its bill of materials, fabrics first", () => {
    expect(bomForLook([buttons, denim, chambray], 4)).toEqual([
      { item: "Denim 10oz", details: "Indigo-dyed, 58 in width, [Supplier], Chennai", qty: "4.2 m" },
      { item: "Chambray", details: "", qty: "1.6 m" },
      { item: "Horn buttons, 20 mm", details: "", qty: "8 pieces" },
    ]);
  });

  it("is empty for a look nothing uses", () => {
    expect(bomForLook(ALL, 7)).toEqual([]);
  });
});
