import type { PaletteColor, UUID } from "../types";
import { counted, lookNumbers, percentages } from "./format";
import { isEmptyLook, lookEnd, rangePieces, rangeSketchIds } from "./looks";
import {
  GARMENT_LENGTHS,
  GARMENT_SLOTS,
  LENGTH_LABELS,
  type GarmentLength,
  type GarmentSlot,
  type RangeLook,
} from "./types";

// The range plan's summary strip (RangePlanner.dc.html:55-59; docs/BRANCH_AI_PLAN.md:154,
// docs/SCREENS.md §23): pieces per slot and per category, lengths, the color spread that draws
// the color bar, the fabric spread, and how many pieces still miss a length, color or fabric.
// Every number is counted from the looks (docs/SCREENS.md:197-198, "Counts are computed, never
// typed"). The mockup's typed strip does not match its own grid: its 16 pieces show as "17
// pieces", and its lengths and color shares (Hip 3, Knee 1, Ankle 5; Indigo 58%) are not what
// the grid holds. Counted, the grid gives "16 pieces across 6 looks", "Hip 7 | Knee 1 |
// Ankle 6" and "Indigo 56% | Faded denim 25% | Rust thread 13% | Unbleached 6%"
// (summary.test.ts).

/** Between the parts of a strip line, as the mockup spaces them (RangePlanner.dc.html:56). */
export const STRIP_SEPARATOR = "  |  ";

export interface SlotCount {
  count: number;
  /** The looks with this slot filled. */
  looks: number[];
}

export interface CategoryCount {
  /** As first written: "Wide trouser". Grouped without regard to case or spacing. */
  category: string;
  count: number;
  looks: number[];
}

export interface LengthCount {
  length: GarmentLength;
  label: string;
  count: number;
}

export interface ColorShare {
  color: PaletteColor;
  count: number;
  /** Whole percent of the colored pieces; the shares add up to 100. */
  percent: number;
  looks: number[];
}

export interface FabricShare {
  /** The material's name when the cell links one, otherwise the cell's fabric. */
  fabric: string;
  material_id: UUID | null;
  count: number;
  /** Whole percent of the pieces with a fabric; the shares add up to 100. */
  percent: number;
  looks: number[];
}

export interface LookEnd {
  look_no: number;
  /** Where the look ends (lookEnd), null when none of its pieces has a length. */
  end: GarmentLength | null;
}

export interface RangeSummary {
  /** Looks in the plan, empty ones included. */
  looks: number;
  /** Looks with at least one piece. */
  filledLooks: number;
  pieces: number;
  /**
   * Sketches in the plan, each counted once however many cells show it ("Read your 6 looks
   * and 11 sketches", RangePlanner.dc.html:64): the number of images the Range Critic is sent.
   */
  sketches: number;
  slots: Record<GarmentSlot, SlotCount>;
  /** Most pieces first, then in order of first appearance. */
  categories: CategoryCount[];
  /** Pieces per length, shortest first, lengths with no pieces left out. */
  lengths: LengthCount[];
  /** Where each look with pieces ends, in look order. */
  lookEnds: LookEnd[];
  /** Most used first, then in order of first appearance. */
  colors: ColorShare[];
  fabrics: FabricShare[];
  /**
   * Pieces still without a length (accessories never need one), a color or a fabric, with
   * their looks.
   */
  missing: Record<"length" | "color" | "fabric", SlotCount>;
}

/** What summarizeRange needs of a materials row to name a linked fabric. */
export interface FabricSource {
  id: UUID;
  name: string;
}

/** Groups in order of first appearance, then sorts most counted first (stable). */
class Tally<T> {
  private groups = new Map<string, { value: T; count: number; looks: number[] }>();

  add(key: string, value: T, lookNo: number): void {
    const group = this.groups.get(key);
    if (group) {
      group.count += 1;
      group.looks.push(lookNo);
    } else {
      this.groups.set(key, { value, count: 1, looks: [lookNo] });
    }
  }

  sorted(): { value: T; count: number; looks: number[] }[] {
    return [...this.groups.values()]
      .map((group) => ({ ...group, looks: lookNumbers(group.looks) }))
      .sort((a, b) => b.count - a.count);
  }
}

function slotCount(looks: number[]): SlotCount {
  return { count: looks.length, looks: lookNumbers(looks) };
}

/**
 * Counts the plan. Pass the project's materials to name linked fabrics by their current name.
 */
export function summarizeRange(
  looks: readonly RangeLook[],
  options: { materials?: readonly FabricSource[] } = {},
): RangeSummary {
  const pieces = rangePieces(looks);
  const materialNames = new Map((options.materials ?? []).map((material) => [material.id, material.name]));

  const slotLooks = Object.fromEntries(GARMENT_SLOTS.map((slot) => [slot, [] as number[]])) as Record<
    GarmentSlot,
    number[]
  >;
  const categories = new Tally<string>();
  const lengthCounts = new Map<GarmentLength, number>();
  const colors = new Tally<PaletteColor>();
  const fabrics = new Tally<{ fabric: string; material_id: UUID | null }>();
  const missing = { length: [] as number[], color: [] as number[], fabric: [] as number[] };

  for (const { look_no, slot, cell } of pieces) {
    slotLooks[slot].push(look_no);

    const category = cell.category.trim();
    if (category) categories.add(category.toLowerCase().replace(/\s+/g, " "), category, look_no);

    if (cell.length) lengthCounts.set(cell.length, (lengthCounts.get(cell.length) ?? 0) + 1);
    else if (slot !== "accessory") missing.length.push(look_no);

    if (cell.color) colors.add(cell.color.hex.toUpperCase(), cell.color, look_no);
    else missing.color.push(look_no);

    const linked = cell.material_id ? materialNames.get(cell.material_id) : undefined;
    const fabric = (linked ?? cell.fabric ?? "").trim();
    if (fabric) {
      const key = linked !== undefined ? `id:${cell.material_id}` : `name:${fabric.toLowerCase().replace(/\s+/g, " ")}`;
      fabrics.add(key, { fabric, material_id: linked !== undefined ? cell.material_id : null }, look_no);
    } else {
      missing.fabric.push(look_no);
    }
  }

  const colorGroups = colors.sorted();
  const colorPercents = percentages(colorGroups.map((group) => group.count));
  const fabricGroups = fabrics.sorted();
  const fabricPercents = percentages(fabricGroups.map((group) => group.count));

  return {
    looks: looks.length,
    filledLooks: looks.filter((look) => !isEmptyLook(look)).length,
    pieces: pieces.length,
    sketches: rangeSketchIds(looks).length,
    slots: Object.fromEntries(GARMENT_SLOTS.map((slot) => [slot, slotCount(slotLooks[slot])])) as Record<
      GarmentSlot,
      SlotCount
    >,
    categories: categories.sorted().map(({ value, count, looks: nos }) => ({ category: value, count, looks: nos })),
    lengths: GARMENT_LENGTHS.filter((length) => lengthCounts.has(length)).map((length) => ({
      length,
      label: LENGTH_LABELS[length],
      count: lengthCounts.get(length) ?? 0,
    })),
    lookEnds: looks.flatMap((look, index) => (isEmptyLook(look) ? [] : [{ look_no: index + 1, end: lookEnd(look) }])),
    colors: colorGroups.map(({ value, count, looks: nos }, index) => ({
      color: value,
      count,
      percent: colorPercents[index],
      looks: nos,
    })),
    fabrics: fabricGroups.map(({ value, count, looks: nos }, index) => ({
      ...value,
      count,
      percent: fabricPercents[index],
      looks: nos,
    })),
    missing: {
      length: slotCount(missing.length),
      color: slotCount(missing.color),
      fabric: slotCount(missing.fabric),
    },
  };
}

// ---------------------------------------------------------------------------------------
// The strip's lines (RangePlanner.dc.html:56-58)
// ---------------------------------------------------------------------------------------

/** "Hip 7  |  Knee 1  |  Ankle 6"; "" when no piece has a length. */
export function lengthLine(summary: RangeSummary): string {
  return summary.lengths.map(({ label, count }) => `${label} ${count}`).join(STRIP_SEPARATOR);
}

/** "Indigo 56%  |  Faded denim 25%  |  ..."; "" when no piece has a color. */
export function colorLine(summary: RangeSummary): string {
  return summary.colors.map(({ color, percent }) => `${color.name} ${percent}%`).join(STRIP_SEPARATOR);
}

/** "Denim 63%  |  Offcuts 13%  |  ..."; "" when no piece has a fabric. */
export function fabricLine(summary: RangeSummary): string {
  return summary.fabrics.map(({ fabric, percent }) => `${fabric} ${percent}%`).join(STRIP_SEPARATOR);
}

/** "16 pieces across 6 looks", "1 piece across 1 look". */
export function piecesLine(summary: RangeSummary): string {
  return `${counted(summary.pieces, "piece", "pieces")} across ${counted(summary.looks, "look", "looks")}`;
}
