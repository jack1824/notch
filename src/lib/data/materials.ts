import { templateFor } from "../disciplines";
import { techPackForLook } from "../fit/compare";
import {
  bomForLook,
  collectionTotal,
  formatAmount,
  formatQty,
  materialNotes,
  materialRow,
  type MaterialNote,
} from "../materials/totals";
import { KIND_LABELS, MATERIAL_KINDS, MATERIAL_UNITS, type Material, type MaterialKind, type MaterialUnit } from "../materials/types";
import type { MaterialInput } from "../materials/validate";
import { listedLooks, MAX_LOOKS } from "../range/looks";
import type { Tables } from "../store/tables";
import type { BomLine, Profile, StageKey, UUID } from "../types";
import { fileHref } from "../files";
import { getStudioSession, lookCountOf } from "./toolkit-common";
import {
  ownProjectOrNull,
  projectToolLinks,
  toolPageProject,
  toolPictures,
  type ProjectToolLinks,
  type ToolPageProject,
  type ToolPicture,
} from "./range";

// Fabric and trims (docs/SCREENS.md §24, docs/BRANCH_AI_PLAN.md §5.5; no mockup): the
// project's materials as table rows, with the engine's sums (src/lib/materials/totals.ts) per
// row, per look and for the collection, what each row still needs (materialNotes), and the
// project's tech pack, whose bill of materials the tracker feeds (bomForLook). mergeBom is the
// one rule for adding a look's materials to a bill of materials that already has lines: it only
// adds, and fills in what was left empty; it never changes what the student wrote. Pure
// builders over the tables plus an async getter.

/** The stage swatch photos are saved to (the Fashion Design template's "Fabric and trims"). */
export const MATERIALS_STAGE: StageKey = "materials";

/** The tech pack's limits (saveTechPack's input in src/app/studio/actions.ts): rows and characters. */
export const BOM_LIMITS = { rows: 60, item: 120, details: 300, qty: 40 } as const;

/** Money as the screen prints it, in rupees: "₹1,520". The store keeps no currency. */
export function rupees(amount: number): string {
  return `₹${formatAmount(amount)}`;
}

/** "₹380 per m", "₹12 per piece"; null without a price. */
export function priceLabel(unitPrice: number | null, unit: MaterialUnit): string | null {
  return unitPrice === null ? null : `${rupees(unitPrice)} per ${unit}`;
}

export interface MaterialSwatchView {
  id: UUID;
  src: string | null;
  color: string;
  alt: string | null;
}

export interface MaterialRowView {
  id: UUID;
  kind: MaterialKind;
  kindLabel: string;
  name: string;
  notes: string | null;
  supplier: string | null;
  city: string | null;
  unitPrice: number | null;
  unit: MaterialUnit;
  /** "₹380 per m", or null without a price. */
  priceLabel: string | null;
  swatch: MaterialSwatchView | null;
  /** Look number to quantity, for the per-look columns. */
  qtyByLook: Record<number, number>;
  /** "28.6 m" */
  totalQtyLabel: string;
  /** "₹10,868", or null without a price. */
  totalCostLabel: string | null;
  /** What the row still needs, in plain words. */
  notes_for_student: MaterialNote[];
  /** The row as the edit form holds it. */
  input: MaterialInput;
}

export interface LookTotalView {
  lookNo: number;
  /** "₹2,834", or null when the look uses nothing priced. */
  costLabel: string | null;
  /** Materials it uses without a price. */
  unpriced: number;
  /** "4.2 m, 7 pieces" */
  quantityLabel: string;
  lines: number;
}

export interface MaterialsView {
  project: ToolPageProject;
  /** In the tracker's order, fabrics and trims as entered. */
  rows: MaterialRowView[];
  /** The per-look columns: every look of the plan, then any other look a material uses. */
  lookNos: number[];
  looks: LookTotalView[];
  totals: {
    /** "₹38,412" */
    costLabel: string;
    byKind: Record<MaterialKind, { rows: number; costLabel: string }>;
    /** "28.6 m, 48 pieces" */
    quantityLabel: string;
    /** Rows used in a look without a price, left out of the cost. */
    unpriced: number;
  };
  /** The range plan's number of looks, or null without a plan. */
  planLooks: number | null;
  /** The project's branch has the Range Planner (Fashion design); else its looks are set in Project details. */
  rangePlanner: boolean;
  /** The project's tech pack, and the look its name gives (null when the name has no look number). */
  techPack: { lookName: string; lookNo: number | null; bomLines: number } | null;
  /**
   * Each look's lines for the tech pack's bill of materials (bomForLook), for looks that use
   * something, with what adding them to the tech pack would do to each (mergeBom; null without
   * a tech pack).
   */
  bomByLook: { lookNo: number; lines: BomLine[]; merge: BomMergePreview | null }[];
  /** Pictures for the swatch picker: the Fabric and trims stage's first. */
  pictures: ToolPicture[];
  links: ProjectToolLinks;
}

/** Quantities by unit in words: "4.2 m, 7 pieces"; "" when there are none. */
export function quantityLabel(quantities: Partial<Record<MaterialUnit, number>>): string {
  return MATERIAL_UNITS.flatMap((unit) => {
    const qty = quantities[unit];
    return qty ? [formatQty(qty, unit)] : [];
  }).join(", ");
}

/** The look number a tech pack's name gives ("Look 4, chore coat"), by the engine's rule; null when it gives none. */
export function techPackLookNo(lookName: string): number | null {
  return Array.from({ length: MAX_LOOKS }, (_, index) => index + 1).find((no) => techPackForLook([{ look_name: lookName }], no)) ?? null;
}

function rowView(t: Tables, owner: Profile, material: Material, planLooks: number | null): MaterialRowView {
  const row = materialRow(material);
  const swatchItem = material.swatch_item_id
    ? t.items.find((item) => item.id === material.swatch_item_id && item.owner_id === owner.id)
    : undefined;
  return {
    id: material.id,
    kind: material.kind,
    kindLabel: KIND_LABELS[material.kind],
    name: material.name,
    notes: material.notes,
    supplier: material.supplier,
    city: material.city,
    unitPrice: material.unit_price,
    unit: material.unit,
    priceLabel: priceLabel(material.unit_price, material.unit),
    swatch: swatchItem
      ? {
          id: swatchItem.id,
          src: fileHref(swatchItem.storage_path),
          color: swatchItem.palette[0]?.hex ?? "#E6E8E1",
          alt: swatchItem.alt_text?.trim() || swatchItem.title?.trim() || null,
        }
      : null,
    qtyByLook: Object.fromEntries(row.looks.map(({ look_no, qty }) => [look_no, qty])),
    totalQtyLabel: formatQty(row.totalQty, material.unit),
    totalCostLabel: row.totalCost === null ? null : rupees(row.totalCost),
    notes_for_student: materialNotes(material, planLooks),
    input: {
      kind: material.kind,
      name: material.name,
      swatch_item_id: material.swatch_item_id,
      supplier: material.supplier,
      city: material.city,
      unit_price: material.unit_price,
      unit: material.unit,
      qty_per_look: { ...material.qty_per_look },
      notes: material.notes,
    },
  };
}

/** null when the project is not the student's. */
export function materialsView(t: Tables, owner: Profile, projectId: string): MaterialsView | null {
  const project = ownProjectOrNull(t, owner, projectId);
  if (!project) return null;
  const materials = t.materials.filter((material) => material.project_id === project.id && material.owner_id === owner.id);
  const plan = t.range_plans.find((candidate) => candidate.project_id === project.id && candidate.owner_id === owner.id);
  const planLooks = plan ? plan.looks.length : null;
  const lookCount = lookCountOf(t, project);
  const total = collectionTotal(materials, lookCount);
  const used = materials.flatMap((material) => materialRow(material).looks.map((look) => look.look_no));
  const pack = t.tech_packs.find((candidate) => candidate.project_id === project.id) ?? null;

  return {
    project: toolPageProject(t, project, "materials_tracker"),
    rows: materials.map((material) => rowView(t, owner, material, planLooks)),
    lookNos: listedLooks(lookCount, used),
    looks: total.looks.map((look) => ({
      lookNo: look.look_no,
      costLabel: look.lines.some((line) => line.cost !== null) ? rupees(look.cost) : null,
      unpriced: look.unpriced,
      quantityLabel: quantityLabel(look.quantities),
      lines: look.lines.length,
    })),
    totals: {
      costLabel: rupees(total.cost),
      byKind: Object.fromEntries(
        MATERIAL_KINDS.map((kind) => [kind, { rows: total.byKind[kind].rows, costLabel: rupees(total.byKind[kind].cost) }]),
      ) as Record<MaterialKind, { rows: number; costLabel: string }>,
      quantityLabel: quantityLabel(total.quantities),
      unpriced: total.unpriced,
    },
    planLooks,
    rangePlanner: templateFor(project.discipline).some((stage) => stage.tools.includes("range_planner")),
    techPack: pack
      ? {
          lookName: pack.look_name,
          lookNo: techPackLookNo(pack.look_name),
          bomLines: pack.bom.filter((line) => !isBlankBomLine(line)).length,
        }
      : null,
    bomByLook: total.looks
      .filter((look) => look.lines.length > 0)
      .map((look) => {
        const lines = bomForLook(materials, look.look_no);
        const merge = pack ? mergeBom(pack.bom, lines) : null;
        return { lookNo: look.look_no, lines, merge: merge ? previewOf(merge) : null };
      }),
    pictures: toolPictures(t, owner, project.id, MATERIALS_STAGE),
    links: projectToolLinks(project.id),
  };
}

export async function getMaterials(projectId: string): Promise<MaterialsView | null> {
  const { t, owner } = await getStudioSession();
  return materialsView(t, owner, projectId);
}

// ---------------------------------------------------------------------------------------
// Adding a look's materials to the tech pack's bill of materials
// ---------------------------------------------------------------------------------------

/** "[qty]" and the like: a value the tech pack builder shows as a placeholder. */
function isPlaceholder(text: string): boolean {
  return /^\s*\[[^\]]*\]\s*$/.test(text);
}

/** A field the student never filled in: empty, or the builder's placeholder. */
function isEmptyField(text: string): boolean {
  return text.trim() === "" || isPlaceholder(text);
}

/** A row the student never filled in (the builder's starting row, or one left empty). */
export function isBlankBomLine(line: BomLine): boolean {
  return [line.item, line.details, line.qty].every(isEmptyField);
}

function cut(text: string, max: number): string {
  return text.trim().slice(0, max).trim();
}

const itemKey = (item: string) => item.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * What adding one tracker line does: "add" puts a new line at the end; "fill" fills in the
 * empty details or quantity of a line the tech pack already has for the item; "keep" leaves
 * such a line as the student wrote it; "left" leaves it out, past the tech pack's row limit.
 */
export type BomOutcome = "add" | "fill" | "keep" | "left";

export interface BomMergeLine {
  /** The line as the tech pack holds it after the merge (for "left", the tracker's line). */
  line: BomLine;
  outcome: BomOutcome;
  /** For "fill": the fields filled in. */
  filled: ("details" | "qty")[];
}

export interface BomMerge {
  bom: BomLine[];
  /** Lines added at the end. */
  added: number;
  /** Lines the tech pack had for the item, with an empty details or quantity filled in. */
  filled: number;
  /** Lines the tech pack had for the item, kept as the student wrote them. */
  kept: number;
  /** Lines that did not fit under the tech pack's row limit. */
  left: number;
  /** Each tracker line's outcome, in the tracker's order. */
  lines: BomMergeLine[];
}

/** What the "Add to tech pack" sheet previews: the merge without the whole bill. */
export type BomMergePreview = Omit<BomMerge, "bom">;

function previewOf({ added, filled, kept, left, lines }: BomMerge): BomMergePreview {
  return { added, filled, kept, left, lines };
}

/**
 * The tech pack's bill of materials with a look's lines from the tracker (bomForLook), by
 * import only: a line whose item the bill does not name yet (ignoring case and spacing) is
 * added at the end; a line it already names keeps what the student wrote, and only an empty
 * (or placeholder) details or quantity is filled in from the tracker; rows never filled in are
 * dropped. Lines are cut to the tech pack's limits, and lines past its row limit are left out
 * and counted.
 */
export function mergeBom(current: readonly BomLine[], incoming: readonly BomLine[]): BomMerge {
  const bom = current.filter((line) => !isBlankBomLine(line)).map((line) => ({ ...line }));
  const lines: BomMergeLine[] = [];
  let added = 0;
  let filled = 0;
  let kept = 0;
  let left = 0;
  for (const line of incoming) {
    const clean = { item: cut(line.item, BOM_LIMITS.item), details: cut(line.details, BOM_LIMITS.details), qty: cut(line.qty, BOM_LIMITS.qty) };
    const found = bom.find((existing) => itemKey(existing.item) === itemKey(clean.item));
    if (found) {
      const fields: ("details" | "qty")[] = [];
      for (const field of ["details", "qty"] as const) {
        if (isEmptyField(found[field]) && clean[field] !== "") {
          found[field] = clean[field];
          fields.push(field);
        }
      }
      if (fields.length > 0) filled += 1;
      else kept += 1;
      lines.push({ line: { ...found }, outcome: fields.length > 0 ? "fill" : "keep", filled: fields });
    } else if (bom.length < BOM_LIMITS.rows) {
      bom.push(clean);
      added += 1;
      lines.push({ line: { ...clean }, outcome: "add", filled: [] });
    } else {
      left += 1;
      lines.push({ line: clean, outcome: "left", filled: [] });
    }
  }
  return { bom, added, filled, kept, left, lines };
}
