import { counted, lookList } from "../range/format";
import { listedLooks, renumberedLook } from "../range/looks";
import type { LookRenumbering } from "../range/types";
import type { BomLine, UUID } from "../types";
import { MATERIAL_KINDS, type Material, type MaterialKind, type MaterialUnit, type QtyPerLook } from "./types";

// The Fabric and Trims Tracker's sums (docs/BRANCH_AI_PLAN.md §5.5, lines 161-165;
// docs/SCREENS.md §24): each row's quantity per look, total quantity and total cost; the
// totals per look and for the collection; the notes a row can carry; and the bill of
// materials a look's tech pack pulls from it (§5.7, line 174). There is no mockup for this
// tool.
//
// Money is summed in whole paise (hundredths), each look's line rounded once, so a row's total
// is the sum of its looks, the collection's total is the sum of the looks' totals and the
// table always adds up. Quantities keep three decimals (a millimetre of fabric). A row with no
// price adds nothing to a cost and is counted as unpriced, so a total never pretends to be
// complete. Quantities of different units are never added together: the totals keep metres,
// pieces and cards apart.

/** One look's quantity of one material. */
export interface LookQty {
  look_no: number;
  qty: number;
}

/** A row of the tracker's table. */
export interface MaterialRow {
  material: Material;
  /** The looks that use it, ascending, with their quantities. */
  looks: LookQty[];
  totalQty: number;
  /** null without a price. */
  totalCost: number | null;
}

/** One material in one look. */
export interface LookLine {
  material_id: UUID;
  name: string;
  kind: MaterialKind;
  unit: MaterialUnit;
  qty: number;
  /** null without a price. */
  cost: number | null;
}

/** The tracker's per-look totals. */
export interface LookTotal {
  look_no: number;
  lines: LookLine[];
  /** The priced lines' cost. */
  cost: number;
  /** Lines without a price, left out of `cost`. */
  unpriced: number;
  /** Quantities by unit; units the look does not use are left out. */
  quantities: Partial<Record<MaterialUnit, number>>;
}

export interface CollectionTotal {
  /** The priced rows' cost. */
  cost: number;
  /** Rows used in a look but without a price, left out of `cost`. */
  unpriced: number;
  byKind: Record<MaterialKind, { rows: number; cost: number }>;
  quantities: Partial<Record<MaterialUnit, number>>;
  /** Every look from 1 to the plan's count, then any higher look a material uses (listedLooks). */
  looks: LookTotal[];
}

/** To a thousandth, dropping float noise: 2.8000000000000003 → 2.8. */
export function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** To the paisa (a hundredth). */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function isLookKey(key: string): boolean {
  return /^[1-9]\d*$/.test(key);
}

function isQty(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * The quantities from the stored jsonb (or anything else): keys that are look numbers from 1,
 * values that are finite numbers above 0, rounded to a thousandth. Everything else is dropped.
 */
export function sanitizeQtyPerLook(raw: unknown): QtyPerLook {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const clean: QtyPerLook = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isLookKey(key) && isQty(value) && roundQty(value) > 0) clean[key] = roundQty(value);
  }
  return clean;
}

/** The looks that use a material, ascending, with their quantities. */
export function lookQuantities(material: Pick<Material, "qty_per_look">): LookQty[] {
  return Object.entries(sanitizeQtyPerLook(material.qty_per_look))
    .map(([key, qty]) => ({ look_no: Number(key), qty: qty ?? 0 }))
    .sort((a, b) => a.look_no - b.look_no);
}

/**
 * How much of the material look `lookNo` uses; 0 when it does not. Read through
 * sanitizeQtyPerLook like every other sum, so a null or broken qty_per_look reads as no looks.
 */
export function qtyForLook(material: Pick<Material, "qty_per_look">, lookNo: number): number {
  return sanitizeQtyPerLook(material.qty_per_look)[String(lookNo)] ?? 0;
}

export function totalQty(material: Pick<Material, "qty_per_look">): number {
  return roundQty(lookQuantities(material).reduce((sum, { qty }) => sum + qty, 0));
}

function paise(unitPrice: number, qty: number): number {
  return Math.round(unitPrice * qty * 100);
}

function hasPrice(material: Pick<Material, "unit_price">): material is { unit_price: number } {
  return typeof material.unit_price === "number" && Number.isFinite(material.unit_price) && material.unit_price >= 0;
}

/** The cost of `qty` of the material, to the paisa; null without a price. */
export function lineCost(material: Pick<Material, "unit_price">, qty: number): number | null {
  return hasPrice(material) ? paise(material.unit_price, qty) / 100 : null;
}

/** The sum of the material's per-look costs; null without a price. */
export function totalCost(material: Pick<Material, "unit_price" | "qty_per_look">): number | null {
  if (!hasPrice(material)) return null;
  const price = material.unit_price;
  return lookQuantities(material).reduce((sum, { qty }) => sum + paise(price, qty), 0) / 100;
}

export function materialRow(material: Material): MaterialRow {
  return { material, looks: lookQuantities(material), totalQty: totalQty(material), totalCost: totalCost(material) };
}

function addQty(quantities: Partial<Record<MaterialUnit, number>>, unit: MaterialUnit, qty: number): void {
  quantities[unit] = roundQty((quantities[unit] ?? 0) + qty);
}

/** One look's materials and totals. */
export function lookTotal(materials: readonly Material[], lookNo: number): LookTotal {
  const lines: LookLine[] = [];
  let costPaise = 0;
  let unpriced = 0;
  const quantities: Partial<Record<MaterialUnit, number>> = {};
  for (const material of materials) {
    const qty = qtyForLook(material, lookNo);
    if (qty === 0) continue;
    const cost = lineCost(material, qty);
    if (cost === null) unpriced += 1;
    else costPaise += paise(material.unit_price as number, qty);
    addQty(quantities, material.unit, qty);
    lines.push({ material_id: material.id, name: material.name, kind: material.kind, unit: material.unit, qty, cost });
  }
  return { look_no: lookNo, lines, cost: costPaise / 100, unpriced, quantities };
}

/** The highest look number any material uses, 0 when none. */
export function highestLook(materials: readonly Material[]): number {
  return materials.reduce((max, material) => Math.max(max, ...lookQuantities(material).map((entry) => entry.look_no)), 0);
}

/**
 * The collection's totals, with a total for every look from 1 to `lookCount` (the range
 * plan's looks) and for any higher look a material uses. A `lookCount` that is not a finite
 * number counts as 0, so the looks the materials use still show.
 */
export function collectionTotal(materials: readonly Material[], lookCount = 0): CollectionTotal {
  const byKind = Object.fromEntries(MATERIAL_KINDS.map((kind) => [kind, { rows: 0, cost: 0 }])) as Record<
    MaterialKind,
    { rows: number; cost: number }
  >;
  const kindPaise: Record<MaterialKind, number> = { fabric: 0, trim: 0 };
  let unpriced = 0;
  const quantities: Partial<Record<MaterialUnit, number>> = {};

  for (const material of materials) {
    byKind[material.kind].rows += 1;
    const qty = totalQty(material);
    const cost = totalCost(material);
    if (qty > 0) addQty(quantities, material.unit, qty);
    if (cost === null) {
      if (qty > 0) unpriced += 1;
    } else {
      kindPaise[material.kind] += Math.round(cost * 100);
    }
  }
  for (const kind of MATERIAL_KINDS) byKind[kind].cost = kindPaise[kind] / 100;

  const used = materials.flatMap((material) => lookQuantities(material).map((entry) => entry.look_no));
  return {
    cost: (kindPaise.fabric + kindPaise.trim) / 100,
    unpriced,
    byKind,
    quantities,
    looks: listedLooks(lookCount, used).map((lookNo) => lookTotal(materials, lookNo)),
  };
}

// ---------------------------------------------------------------------------------------
// Edits
// ---------------------------------------------------------------------------------------

/** Sets one look's quantity; 0, a negative or null clears it. Quantities are cleaned. */
export function setQtyForLook(material: Material, lookNo: number, qty: number | null): Material {
  if (!Number.isInteger(lookNo) || lookNo < 1) return material;
  const next = sanitizeQtyPerLook(material.qty_per_look);
  if (qty === null || !isQty(qty) || roundQty(qty) === 0) delete next[String(lookNo)];
  else next[String(lookNo)] = roundQty(qty);
  return { ...material, qty_per_look: next };
}

/**
 * Follows the range plan when looks are removed or moved (removeLook and moveLook in
 * src/lib/range): quantities move to the looks' new numbers, and a removed look's quantity
 * is dropped and returned so the screen can say so.
 */
export function renumberQtyPerLook(
  material: Material,
  renumbering: LookRenumbering,
): { material: Material; dropped: LookQty[] } {
  const next: QtyPerLook = {};
  const dropped: LookQty[] = [];
  for (const { look_no, qty } of lookQuantities(material)) {
    const to = renumberedLook(look_no, renumbering);
    if (to === null) dropped.push({ look_no, qty });
    else next[String(to)] = qty;
  }
  return { material: { ...material, qty_per_look: next }, dropped };
}

// ---------------------------------------------------------------------------------------
// What the screen prints
// ---------------------------------------------------------------------------------------

/** Quantities as data: 2.8 → "2.8", 10 → "10", 0.125 → "0.125". */
export function formatNumber(value: number): string {
  return String(roundQty(value));
}

/** "2.8 m", "1 piece", "6 pieces", "2 cards". */
export function formatQty(qty: number, unit: MaterialUnit): string {
  const n = formatNumber(qty);
  if (unit === "m") return `${n} m`;
  const [one, many] = unit === "piece" ? ["piece", "pieces"] : ["card", "cards"];
  return `${n} ${roundQty(qty) === 1 ? one : many}`;
}

/** Money as data, grouped as students in India read it: 1250 → "1,250", 1250.5 → "1,250.50". */
export function formatAmount(value: number): string {
  const rounded = roundMoney(value);
  const whole = Number.isInteger(rounded);
  return rounded.toLocaleString("en-IN", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  });
}

export interface MaterialNote {
  id: "unused" | "unpriced" | "outside_range";
  message: string;
}

/**
 * What a row still needs, in plain words: no look uses it, it has no price, or it has a
 * quantity for a look the range plan does not have (`lookCount` looks; pass null when the
 * project has no range plan, to skip that note).
 */
export function materialNotes(material: Material, lookCount: number | null): MaterialNote[] {
  const notes: MaterialNote[] = [];
  const looks = lookQuantities(material);
  if (looks.length === 0) {
    notes.push({ id: "unused", message: "No look uses this yet. Add a quantity for each look that does." });
  } else if (!hasPrice(material)) {
    notes.push({
      id: "unpriced",
      message: `No price yet. Add the price per ${material.unit === "m" ? "metre" : material.unit} to count it in the cost.`,
    });
  }
  if (lookCount !== null) {
    const outside = looks.filter((entry) => entry.look_no > lookCount).map((entry) => entry.look_no);
    if (outside.length > 0) {
      notes.push({
        id: "outside_range",
        message: `The range plan has ${counted(lookCount, "look", "looks")}, but this has a quantity for ${lookList(outside)}. Move it to a look in the plan or clear it.`,
      });
    }
  }
  return notes;
}

/**
 * The fabrics a range plan cell can pick (docs/BRANCH_AI_PLAN.md:153, "fabric (from materials
 * tracker)"), by name. The cell keeps the id as material_id and the name as fabric.
 */
export function fabricChoices(materials: readonly Material[]): { material_id: UUID; name: string }[] {
  return materials
    .filter((material) => material.kind === "fabric" && material.name.trim() !== "")
    .map((material) => ({ material_id: material.id, name: material.name.trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

// ---------------------------------------------------------------------------------------
// The tech pack's bill of materials
// ---------------------------------------------------------------------------------------

/**
 * The bill of materials for look `lookNo`'s tech pack (docs/BRANCH_AI_PLAN.md:174): every
 * material the look uses, fabrics first, each in the tracker's order. Details are the
 * material's notes, supplier and city. The quantity is the look's, which is the tech pack's
 * "Qty per garment" (TechPack.dc.html:83) when the look's tech pack covers one garment.
 */
export function bomForLook(materials: readonly Material[], lookNo: number): BomLine[] {
  return MATERIAL_KINDS.flatMap((kind) =>
    materials
      .filter((material) => material.kind === kind && qtyForLook(material, lookNo) > 0)
      .map((material) => ({
        item: material.name,
        details: [material.notes, material.supplier, material.city]
          .map((part) => part?.trim() ?? "")
          .filter((part) => part !== "")
          .join(", "),
        qty: formatQty(qtyForLook(material, lookNo), material.unit),
      })),
  );
}
