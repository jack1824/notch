import type { UUID } from "../types";

// The materials record (docs/DATA_MODEL.md, table "materials"; docs/BRANCH_AI_PLAN.md §5.5,
// lines 161-165, and §8, line 277): one fabric or trim of a project, with its swatch,
// supplier, city, price per unit and the quantity each look uses. Keys are snake_case, as
// the columns. Total quantity and total cost are not stored; totals.ts counts them.

export const MATERIAL_KINDS = ["fabric", "trim"] as const;

export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export const KIND_LABELS: Record<MaterialKind, string> = { fabric: "Fabric", trim: "Trim" };

/** Metres for fabric, pieces (buttons, zips) and cards (buttons or hooks sold on a card). */
export const MATERIAL_UNITS = ["m", "piece", "card"] as const;

export type MaterialUnit = (typeof MATERIAL_UNITS)[number];

/** For the unit picker. Quantities print short: "2.8 m", "6 pieces" (formatQty). */
export const UNIT_LABELS: Record<MaterialUnit, string> = { m: "Metres", piece: "Pieces", card: "Cards" };

/**
 * Look number to quantity, in the material's unit. jsonb object keys are strings, so look 3
 * is "3". A look that does not use the material has no key (0 is read the same way).
 */
export type QtyPerLook = Partial<Record<string, number>>;

/** A row of `materials`. */
export interface Material {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  kind: MaterialKind;
  /** "Denim 10oz", "Horn buttons, 20 mm" */
  name: string;
  /** The swatch photo, an item. */
  swatch_item_id: UUID | null;
  supplier: string | null;
  city: string | null;
  /** Price per unit. The plan names no currency and none is stored; the screen adds it. */
  unit_price: number | null;
  unit: MaterialUnit;
  qty_per_look: QtyPerLook;
  notes: string | null;
}
