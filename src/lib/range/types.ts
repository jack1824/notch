import type { PaletteColor, Timestamp, UUID } from "../types";

// The range plan record (docs/DATA_MODEL.md, table "range_plans"; docs/BRANCH_AI_PLAN.md §5.3,
// lines 151-156, and §8, line 276): one plan per project, a list of looks, each look a
// row of five garment slots (top, bottom, dress, outerwear, accessory). Each filled cell holds
// the sketch, the category, the length, a color from the project palette and a fabric from
// the Fabric and Trims Tracker. Keys are snake_case, as the jsonb is stored.
//
// Choices the data model leaves open, made here:
// - A look's number is its position (1 to N), as RangePlanner.dc.html:101 numbers them. Looks
//   are not stored with a number; removing or moving a look renumbers the ones after it, and
//   the edit returns a LookRenumbering so materials and fittings can follow (looks.ts).
// - "category" is the garment as the student names it ("Boxy shirt", "Wide trouser"), the
//   cell's title in RangePlanner.dc.html:46 and :92-97. The slot is the column.
// - "length" is null for pieces without a hem length, such as accessories (the mockup's tool
//   bag, :93, shows a fabric and no length).
// - "color" keeps the palette color's name and hex, so the plan reads the same if the
//   palette is renamed later.
// - "fabric" is the name shown in the cell ("Denim 10oz"); material_id links it to the
//   materials row it was picked from, when it was.
// - A look may have a name ("the rain dress"); without one its title comes from its main
//   piece (lookTitle in looks.ts).

/** The five columns of the grid, in the mockup's order (RangePlanner.dc.html:37). */
export const GARMENT_SLOTS = ["top", "bottom", "dress", "outerwear", "accessory"] as const;

export type GarmentSlot = (typeof GARMENT_SLOTS)[number];

/** Column headers (RangePlanner.dc.html:37). */
export const SLOT_LABELS: Record<GarmentSlot, string> = {
  top: "Top",
  bottom: "Bottom",
  dress: "Dress",
  outerwear: "Outerwear",
  accessory: "Accessory",
};

/** Hem lengths, shortest to longest (docs/BRANCH_AI_PLAN.md:153). */
export const GARMENT_LENGTHS = ["crop", "hip", "knee", "midi", "ankle", "floor"] as const;

export type GarmentLength = (typeof GARMENT_LENGTHS)[number];

export const LENGTH_LABELS: Record<GarmentLength, string> = {
  crop: "Crop",
  hip: "Hip",
  knee: "Knee",
  midi: "Midi",
  ankle: "Ankle",
  floor: "Floor",
};

/** One filled cell of the grid: a piece of a look. */
export interface RangeCell {
  /** The sketch shown as the thumbnail, an item dragged in from the Ideation stage. */
  sketch_item_id: UUID | null;
  /** The garment as the student names it: "Boxy shirt". "" until it is named. */
  category: string;
  length: GarmentLength | null;
  /** From the project palette. */
  color: PaletteColor | null;
  /** The fabric's name as shown in the cell: "Denim 10oz". */
  fabric: string | null;
  /** The materials row the fabric was picked from (src/lib/materials). */
  material_id: UUID | null;
}

/** One row of the grid. Its number is its position, 1 to N. */
export interface RangeLook {
  /** Optional: "the rain dress". null gives a title from the main piece. */
  name: string | null;
  /** Every slot is present; null is an empty cell. */
  cells: Record<GarmentSlot, RangeCell | null>;
}

/** A row of `range_plans`. */
export interface RangePlan {
  /** Primary key: one plan per project. */
  project_id: UUID;
  looks: RangeLook[];
  updated_at: Timestamp;
}

/**
 * How look numbers changed after an edit: every look whose number changed, with its new
 * number, or null when the look was removed. Plain data, so a server action can pass it on
 * to the materials (renumberQtyPerLook) and fittings (renumberFittings) that name looks by
 * number.
 */
export type LookRenumbering = { from: number; to: number | null }[];

/**
 * What a check or the Range Critic is about. The plan's range_critic areas
 * (docs/BRANCH_AI_PLAN.md:236). The mockup's "Zero waste" observation
 * (RangePlanner.dc.html:119) is not one of them; the plan wins, so it would be "cohesion".
 */
export const RANGE_AREAS = ["cohesion", "gaps", "color", "proportion", "silhouette", "fabric"] as const;

export type RangeArea = (typeof RANGE_AREAS)[number];

/** The area's label as the critic panel shows it (RangePlanner.dc.html:67, :116-119). */
export const AREA_LABELS: Record<RangeArea, string> = {
  cohesion: "Cohesion",
  gaps: "Gaps",
  color: "Color",
  proportion: "Proportion",
  silhouette: "Silhouette",
  fabric: "Fabric",
};
