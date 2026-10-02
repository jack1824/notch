import type { Hex, UUID } from "../types";
import { rangeChecks, type FlagLevel } from "./checks";
import { counted } from "./format";
import { lookPieces, lookTitle, rangeSketchIds } from "./looks";
import { summarizeRange, type FabricSource, type RangeSummary } from "./summary";
import type { GarmentLength, GarmentSlot, RangeArea, RangeLook } from "./types";

// What the Range Critic (the range_critic capability, docs/BRANCH_AI_PLAN.md:236, N3) will
// read and return. Its input is "range plan JSON + sketch images": rangeCriticInput gives the
// looks as plain JSON with titles and resolved fabric names, the counted summary, the
// rule-based flags (so the AI can build on them instead of repeating them) and the sketch item
// ids for the images. The AI call, its prompt and the parsing of its answer are N3's; nothing
// here calls a model. RangeCriticObservation is the output shape the plan gives, which the
// critic panel renders (RangePlanner.dc.html:62-73).

/** One observation the critic returns (docs/BRANCH_AI_PLAN.md:236). */
export interface RangeCriticObservation {
  area: RangeArea;
  /** What it noticed: "Five of six looks end at the ankle." */
  finding: string;
  /** The looks involved. */
  looks: number[];
  /** A question, never a redraw: "Is that rhythm intentional, or could one look break it?" */
  suggestion: string;
}

export interface RangeCriticPiece {
  slot: GarmentSlot;
  category: string;
  length: GarmentLength | null;
  color: { name: string; hex: Hex } | null;
  fabric: string | null;
  sketch_item_id: UUID | null;
}

export interface RangeCriticInput {
  looks: { no: number; title: string; pieces: RangeCriticPiece[] }[];
  summary: {
    looks: number;
    pieces: number;
    sketches: number;
    slots: Record<GarmentSlot, number>;
    lengths: { length: GarmentLength; count: number }[];
    look_ends: { look_no: number; end: GarmentLength | null }[];
    colors: { name: string; hex: Hex; percent: number; looks: number[] }[];
    fabrics: { fabric: string; percent: number; looks: number[] }[];
  };
  /** What the rules already found. */
  checks: { area: RangeArea; level: FlagLevel; finding: string; looks: number[] }[];
  /** Each sketch once, in look order: the images to send with the plan. summary.sketches counts them. */
  sketch_item_ids: UUID[];
}

/** The plan as the critic reads it. Pass the project's materials to name linked fabrics. */
export function rangeCriticInput(
  looks: readonly RangeLook[],
  options: { materials?: readonly FabricSource[] } = {},
): RangeCriticInput {
  const materialNames = new Map((options.materials ?? []).map((material) => [material.id, material.name]));
  const summary = summarizeRange(looks, options);
  const flags = rangeChecks(looks, { summary });

  return {
    looks: looks.map((look, index) => ({
      no: index + 1,
      title: lookTitle(look, index + 1),
      pieces: lookPieces(look, index + 1).map(({ slot, cell }) => ({
        slot,
        category: cell.category,
        length: cell.length,
        color: cell.color ? { name: cell.color.name, hex: cell.color.hex } : null,
        fabric: (cell.material_id ? materialNames.get(cell.material_id) : undefined) ?? cell.fabric,
        sketch_item_id: cell.sketch_item_id,
      })),
    })),
    summary: {
      looks: summary.looks,
      pieces: summary.pieces,
      sketches: summary.sketches,
      slots: Object.fromEntries(Object.entries(summary.slots).map(([slot, { count }]) => [slot, count])) as Record<
        GarmentSlot,
        number
      >,
      lengths: summary.lengths.map(({ length, count }) => ({ length, count })),
      look_ends: summary.lookEnds,
      colors: summary.colors.map(({ color, percent, looks: nos }) => ({ name: color.name, hex: color.hex, percent, looks: nos })),
      fabrics: summary.fabrics.map(({ fabric, percent, looks: nos }) => ({ fabric, percent, looks: nos })),
    },
    checks: flags.map(({ area, level, detail, looks: nos }) => ({ area, level, finding: detail, looks: nos })),
    sketch_item_ids: rangeSketchIds(looks),
  };
}

/**
 * The critic panel's opening line (RangePlanner.dc.html:64): "Read your 6 looks and 11
 * sketches." Without sketches: "Read your 6 looks."
 */
export function criticScopeLine(summary: RangeSummary): string {
  const looks = `Read your ${counted(summary.looks, "look", "looks")}`;
  return summary.sketches > 0 ? `${looks} and ${counted(summary.sketches, "sketch", "sketches")}.` : `${looks}.`;
}
