import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { buildSeed } from "../store/seed";
import { BOM_LIMITS, isBlankBomLine, materialsView, mergeBom, priceLabel, quantityLabel, rupees, techPackLookNo } from "./materials";
import { studentOf } from "./studio";

// Fabric and trims on the seed: Kabir's four fabrics and one trim for Indigo workwear, the
// engine's totals as the screen prints them, and adding a look's lines to a bill of materials.

const t = buildSeed();
const kabir = studentOf(t, "kabirmenon");
const aditi = studentOf(t, "aditirao");
const INDIGO = SHOWCASE_ID.project.kabirIndigo;

describe("materialsView", () => {
  const view = materialsView(t, kabir, INDIGO);

  it("names the project and its stage", () => {
    expect(view?.project.contextLine).toBe("Indigo workwear, zero waste  |  Stage 6, Fabric and trims");
  });

  it("gives each row its price, total and cost in rupees", () => {
    expect(view?.rows.map((row) => [row.name, row.priceLabel, row.totalQtyLabel, row.totalCostLabel])).toEqual([
      ["Denim", "₹380 per m", "19.2 m", "₹7,296"],
      ["Denim 10oz", "₹420 per m", "1.8 m", "₹756"],
      ["Chambray", "₹310 per m", "1.8 m", "₹558"],
      ["Unbleached", "₹190 per m", "2 m", "₹380"],
      ["Metal shank buttons, 17 mm", "₹12 per piece", "48 pieces", "₹576"],
    ]);
    expect(view?.rows[0].qtyByLook).toEqual({ 1: 1.4, 2: 3.1, 3: 3.2, 4: 4, 5: 3.9, 6: 3.6 });
    expect(view?.rows.every((row) => row.notes_for_student.length === 0)).toBe(true);
  });

  it("totals the collection, each kind and each look", () => {
    expect(view?.totals).toEqual({
      costLabel: "₹9,566",
      byKind: { fabric: { rows: 4, costLabel: "₹8,990" }, trim: { rows: 1, costLabel: "₹576" } },
      quantityLabel: "24.8 m, 48 pieces",
      unpriced: 0,
    });
    expect(view?.lookNos).toEqual([1, 2, 3, 4, 5, 6]);
    expect(view?.looks[0]).toEqual({ lookNo: 1, costLabel: "₹1,372", unpriced: 0, quantityLabel: "3.2 m, 7 pieces", lines: 3 });
  });

  it("gives each look's bill of materials lines, fabrics first", () => {
    const look4 = view?.bomByLook.find((look) => look.lookNo === 4);
    expect(look4?.lines).toEqual([
      { item: "Denim", details: "Indigo-dyed cotton, full width used for the zero-waste lays.", qty: "4 m" },
      { item: "Chambray", details: "", qty: "1.8 m" },
      { item: "Metal shank buttons, 17 mm", details: "", qty: "13 pieces" },
    ]);
    expect(look4?.merge).toBeNull();
    expect(view?.techPack).toBeNull();
  });

  it("previews what adding a look does to the tech pack it has", () => {
    const withPack = buildSeed();
    const owner = studentOf(withPack, "kabirmenon");
    withPack.tech_packs.push({
      ...withPack.tech_packs[0],
      project_id: INDIGO,
      look_name: "Look 4, chore coat",
      bom: [{ item: "Denim", details: "Cut on the cross grain", qty: "" }],
    });
    const look4 = materialsView(withPack, owner, INDIGO)?.bomByLook.find((look) => look.lookNo === 4);
    expect(look4?.merge?.lines.map((line) => [line.line.item, line.outcome, line.line.details, line.line.qty])).toEqual([
      ["Denim", "fill", "Cut on the cross grain", "4 m"],
      ["Chambray", "add", "", "1.8 m"],
      ["Metal shank buttons, 17 mm", "add", "", "13 pieces"],
    ]);
  });

  it("is null for another student's project", () => {
    expect(materialsView(t, kabir, ID.project.monsoon)).toBeNull();
    expect(materialsView(t, aditi, INDIGO)).toBeNull();
  });

  it("opens empty on a project with no materials", () => {
    const kolam = materialsView(t, aditi, ID.project.kolam);
    expect(kolam?.rows).toEqual([]);
    expect(kolam?.totals.costLabel).toBe("₹0");
    expect(kolam?.lookNos).toEqual([1, 2, 3, 4]);
  });
});

describe("labels", () => {
  it("writes rupees, prices and quantities", () => {
    expect(rupees(1250.5)).toBe("₹1,250.50");
    expect(rupees(125000)).toBe("₹1,25,000");
    expect(priceLabel(12, "piece")).toBe("₹12 per piece");
    expect(priceLabel(null, "m")).toBeNull();
    expect(quantityLabel({ m: 4.2, piece: 1, card: 2 })).toBe("4.2 m, 1 piece, 2 cards");
    expect(quantityLabel({})).toBe("");
  });

  it("reads the look a tech pack names", () => {
    expect(techPackLookNo("Look 4, chore coat")).toBe(4);
    expect(techPackLookNo("look 1")).toBe(1);
    expect(techPackLookNo("The rain dress")).toBeNull();
  });
});

describe("mergeBom", () => {
  const incoming = [
    { item: "Denim", details: "Indigo-dyed cotton", qty: "4 m" },
    { item: "Chambray", details: "", qty: "1.8 m" },
  ];

  it("drops rows never filled in and adds the look's lines", () => {
    const merged = mergeBom([{ item: "", details: "", qty: "[qty]" }], incoming);
    expect(merged).toMatchObject({ bom: incoming, added: 2, filled: 0, kept: 0, left: 0 });
    expect(merged.lines.map((line) => line.outcome)).toEqual(["add", "add"]);
  });

  it("never changes what the student wrote in a line for the same item", () => {
    const current = [
      { item: "Thread", details: "Rust, Tex 40", qty: "2 cones" },
      { item: "  denim ", details: "Cut on the cross grain, selvedge at the hem", qty: "2.1 m" },
      { item: "Metal shank buttons, 17 mm", details: "Antique brass, laser-etched logo", qty: "7" },
    ];
    const merged = mergeBom(current, [...incoming, { item: "Metal shank buttons, 17 mm", details: "", qty: "7 pieces" }]);
    expect(merged.bom).toEqual([...current, { item: "Chambray", details: "", qty: "1.8 m" }]);
    expect(merged).toMatchObject({ added: 1, filled: 0, kept: 2, left: 0 });
    expect(merged.lines.map((line) => [line.line.item, line.outcome])).toEqual([
      ["  denim ", "keep"],
      ["Chambray", "add"],
      ["Metal shank buttons, 17 mm", "keep"],
    ]);
    // Adding again changes nothing.
    expect(mergeBom(merged.bom, incoming)).toMatchObject({ added: 0, filled: 0, kept: 2 });
  });

  it("fills in only an empty or placeholder details and quantity", () => {
    const merged = mergeBom(
      [
        { item: "Denim", details: "", qty: "[qty]" },
        { item: "Chambray", details: "[details]", qty: "2 m" },
      ],
      incoming,
    );
    expect(merged.bom).toEqual([
      { item: "Denim", details: "Indigo-dyed cotton", qty: "4 m" },
      // The tracker has no details for chambray, so its placeholder stays for the student.
      { item: "Chambray", details: "[details]", qty: "2 m" },
    ]);
    expect(merged).toMatchObject({ added: 0, filled: 1, kept: 1 });
    expect(merged.lines[0]).toEqual({ line: { item: "Denim", details: "Indigo-dyed cotton", qty: "4 m" }, outcome: "fill", filled: ["details", "qty"] });
  });

  it("keeps to the tech pack's limits", () => {
    const full = Array.from({ length: BOM_LIMITS.rows }, (_, index) => ({ item: `Line ${index}`, details: "", qty: "1" }));
    expect(mergeBom(full, incoming)).toMatchObject({ added: 0, left: 2 });
    expect(mergeBom(full, incoming).lines.map((line) => line.outcome)).toEqual(["left", "left"]);
    const long = mergeBom([], [{ item: "x".repeat(200), details: "y".repeat(400), qty: "z".repeat(60) }]).bom[0];
    expect([long.item.length, long.details.length, long.qty.length]).toEqual([BOM_LIMITS.item, BOM_LIMITS.details, BOM_LIMITS.qty]);
  });

  it("knows a blank row", () => {
    expect(isBlankBomLine({ item: " ", details: "", qty: "[qty]" })).toBe(true);
    expect(isBlankBomLine({ item: "Denim", details: "", qty: "" })).toBe(false);
  });
});
