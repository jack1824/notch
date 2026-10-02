import { MATERIAL_KINDS, MATERIAL_UNITS, type Material, type MaterialKind, type MaterialUnit } from "./types";

// Checks a material before it is saved (docs/DATA_MODEL.md, table "materials"), so the
// server action and the form share one set of rules and messages. Each problem names its
// field and says what to do, in the Studio's voice. The limits are ours, in line with the
// tech pack builder's (src/components/studio/tech-pack/model.ts).

/** The longest text each field keeps. */
export const MAX_MATERIAL_TEXT = { name: 120, supplier: 120, city: 80, notes: 500 } as const;

/** The highest price per unit and quantity per look the tracker takes. */
export const MAX_UNIT_PRICE = 1_000_000;
export const MAX_QTY = 10_000;

/** What the form edits: the row without its ids. */
export type MaterialInput = Pick<
  Material,
  "kind" | "name" | "swatch_item_id" | "supplier" | "city" | "unit_price" | "unit" | "qty_per_look" | "notes"
>;

export interface MaterialProblem {
  field: keyof MaterialInput;
  message: string;
}

export function isMaterialKind(value: unknown): value is MaterialKind {
  return typeof value === "string" && (MATERIAL_KINDS as readonly string[]).includes(value);
}

export function isMaterialUnit(value: unknown): value is MaterialUnit {
  return typeof value === "string" && (MATERIAL_UNITS as readonly string[]).includes(value);
}

/** Every problem with the input; an empty list means it can be saved. */
export function validateMaterial(input: MaterialInput): MaterialProblem[] {
  const problems: MaterialProblem[] = [];
  const kind = isMaterialKind(input.kind) ? input.kind : null;

  if (!kind) problems.push({ field: "kind", message: "Choose fabric or trim." });

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name === "") problems.push({ field: "name", message: `Give this ${kind ?? "material"} a name.` });
  else if (name.length > MAX_MATERIAL_TEXT.name) {
    problems.push({ field: "name", message: `Shorten the name to ${MAX_MATERIAL_TEXT.name} characters or fewer.` });
  }

  for (const field of ["supplier", "city", "notes"] as const) {
    const value = input[field];
    if (value !== null && typeof value !== "string") {
      problems.push({ field, message: `Enter the ${field} as text.` });
    } else if (value && value.trim().length > MAX_MATERIAL_TEXT[field]) {
      problems.push({ field, message: `Shorten the ${field} to ${MAX_MATERIAL_TEXT[field]} characters or fewer.` });
    }
  }

  if (!isMaterialUnit(input.unit)) {
    problems.push({ field: "unit", message: "Choose a unit: metres, pieces or cards." });
  }

  const price = input.unit_price;
  if (price !== null && (typeof price !== "number" || !Number.isFinite(price) || price < 0 || price > MAX_UNIT_PRICE)) {
    problems.push({ field: "unit_price", message: `Enter a price from 0 to ${MAX_UNIT_PRICE.toLocaleString("en-IN")}, or leave it empty.` });
  }

  const qty = input.qty_per_look;
  if (typeof qty !== "object" || qty === null || Array.isArray(qty)) {
    problems.push({ field: "qty_per_look", message: "Enter a quantity for each look that uses this." });
  } else {
    // Bad look keys get one message between them; bad quantities one each, naming the look.
    const badKeys = Object.keys(qty).filter((key) => !/^[1-9]\d*$/.test(key));
    if (badKeys.length > 0) {
      problems.push({ field: "qty_per_look", message: "Pick looks from the range plan by their number." });
    }
    for (const [key, value] of Object.entries(qty)) {
      if (badKeys.includes(key)) continue;
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_QTY) {
        problems.push({
          field: "qty_per_look",
          message: `Enter a quantity from 0 to ${MAX_QTY.toLocaleString("en-IN")} for look ${key}.`,
        });
      }
    }
  }

  return problems;
}
