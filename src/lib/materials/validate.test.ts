import { describe, expect, it } from "vitest";
import { MAX_MATERIAL_TEXT, MAX_QTY, MAX_UNIT_PRICE, validateMaterial, type MaterialInput } from "./validate";

const good: MaterialInput = {
  kind: "fabric",
  name: "Denim 10oz",
  swatch_item_id: null,
  supplier: "[Supplier]",
  city: "Chennai",
  unit_price: 420,
  unit: "m",
  qty_per_look: { "1": 2.4, "4": 4.2 },
  notes: null,
};

const messages = (input: MaterialInput) => validateMaterial(input).map((problem) => `${problem.field}: ${problem.message}`);

describe("validateMaterial", () => {
  it("passes a complete row, and one with only the essentials", () => {
    expect(validateMaterial(good)).toEqual([]);
    expect(
      validateMaterial({ ...good, supplier: null, city: null, unit_price: null, qty_per_look: {}, notes: null }),
    ).toEqual([]);
    expect(validateMaterial({ ...good, unit_price: 0, qty_per_look: { "2": 0 } })).toEqual([]);
  });

  it("asks for a name in the row's own words", () => {
    expect(messages({ ...good, name: "  " })).toEqual(["name: Give this fabric a name."]);
    expect(messages({ ...good, kind: "trim", name: "" })).toEqual(["name: Give this trim a name."]);
    expect(messages({ ...good, name: "x".repeat(MAX_MATERIAL_TEXT.name + 1) })).toEqual([
      "name: Shorten the name to 120 characters or fewer.",
    ]);
  });

  it("checks the kind and unit", () => {
    expect(messages({ ...good, kind: "lining" as never, name: "" })).toEqual([
      "kind: Choose fabric or trim.",
      "name: Give this material a name.",
    ]);
    expect(messages({ ...good, unit: "yard" as never })).toEqual(["unit: Choose a unit: metres, pieces or cards."]);
  });

  it("keeps prices from 0 to the limit", () => {
    const priceProblem = "unit_price: Enter a price from 0 to 10,00,000, or leave it empty.";
    expect(messages({ ...good, unit_price: -1 })).toEqual([priceProblem]);
    expect(messages({ ...good, unit_price: Number.NaN })).toEqual([priceProblem]);
    expect(messages({ ...good, unit_price: MAX_UNIT_PRICE + 1 })).toEqual([priceProblem]);
    expect(messages({ ...good, unit_price: MAX_UNIT_PRICE })).toEqual([]);
  });

  it("checks every look's quantity", () => {
    expect(messages({ ...good, qty_per_look: { "3": -2, "5": MAX_QTY + 1, "6": MAX_QTY } })).toEqual([
      "qty_per_look: Enter a quantity from 0 to 10,000 for look 3.",
      "qty_per_look: Enter a quantity from 0 to 10,000 for look 5.",
    ]);
    expect(messages({ ...good, qty_per_look: { "0": 1 } })).toEqual([
      "qty_per_look: Pick looks from the range plan by their number.",
    ]);
    expect(messages({ ...good, qty_per_look: { "0": 1, a: 2, x: 3 } as never })).toEqual([
      "qty_per_look: Pick looks from the range plan by their number.",
    ]);
    expect(messages({ ...good, qty_per_look: { a: 1, "3": -2 } as never })).toEqual([
      "qty_per_look: Pick looks from the range plan by their number.",
      "qty_per_look: Enter a quantity from 0 to 10,000 for look 3.",
    ]);
    expect(messages({ ...good, qty_per_look: [] as never })).toEqual([
      "qty_per_look: Enter a quantity for each look that uses this.",
    ]);
  });

  it("limits the free text", () => {
    expect(messages({ ...good, notes: "n".repeat(MAX_MATERIAL_TEXT.notes + 1), city: "c".repeat(81) })).toEqual([
      "city: Shorten the city to 80 characters or fewer.",
      "notes: Shorten the notes to 500 characters or fewer.",
    ]);
  });

  it("uses no em dashes", () => {
    const all = validateMaterial({
      ...good,
      kind: "x" as never,
      name: "",
      unit: "x" as never,
      unit_price: -1,
      qty_per_look: { a: -1 } as never,
    });
    expect(all.length).toBeGreaterThan(3);
    for (const problem of all) expect(problem.message).not.toMatch(/—/);
  });
});
