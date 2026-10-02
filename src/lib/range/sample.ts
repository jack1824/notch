import { COLORS } from "../mock/colors";
import type { PaletteColor } from "../types";
import { emptyLook } from "./looks";
import type { GarmentLength, GarmentSlot, RangeCell, RangeLook } from "./types";

// Kabir's range as RangePlanner.dc.html draws it (the grid in its script, lines 91-98): six
// looks of Indigo workwear, zero waste. For the tests, and to seed his plan when the Range
// Planner is built. Colors are his project's palette (src/lib/mock/showcase.ts), so the
// mockup's "Rust" (#9A4A26, :57) is the palette's "Rust thread". "Offcuts" is the tool bags'
// fabric with no length (:93, :97). The mockup has no sketch ids, so each garment gets one
// placeholder sketch, shared by every look that repeats it (the wide trouser in looks 1, 3
// and 5, the chore coat in looks 4 and 6): 16 pieces drawn from 11 sketches, the critic's
// "Read your 6 looks and 11 sketches" (:64). Swap them for real item ids when seeding.

const IND = COLORS.indigo;
const DEN = COLORS.fadedDenim;
const UNB = COLORS.unbleached;
const RUST = COLORS.rustThread;

type Row = Partial<Record<GarmentSlot, [category: string, length: GarmentLength | null, fabric: string, color: PaletteColor]>>;

/** RangePlanner.dc.html:92-97, slot by slot. */
const ROWS: Row[] = [
  { top: ["Boxy shirt", "hip", "Denim 10oz", IND], bottom: ["Wide trouser", "ankle", "Denim", DEN] },
  {
    top: ["Work tunic", "hip", "Denim", DEN],
    bottom: ["Cargo trouser", "ankle", "Denim", IND],
    accessory: ["Tool bag", null, "Offcuts", RUST],
  },
  { bottom: ["Wide trouser", "ankle", "Denim", IND], dress: ["Apron dress", "knee", "Denim", IND] },
  {
    top: ["Boxy shirt", "hip", "Chambray", DEN],
    bottom: ["Carpenter pant", "ankle", "Denim", IND],
    outerwear: ["Chore coat", "hip", "Denim", IND],
  },
  {
    top: ["Overshirt", "hip", "Unbleached", UNB],
    bottom: ["Wide trouser", "ankle", "Denim", IND],
    outerwear: ["Field jacket", "hip", "Denim", IND],
  },
  {
    bottom: ["Coverall", "ankle", "Denim", IND],
    outerwear: ["Chore coat", "hip", "Rust stitch", RUST],
    accessory: ["Tool bag", null, "Offcuts", DEN],
  },
];

/** "Wide trouser" → "sketch-wide-trouser": one placeholder sketch per garment. */
function sketchId(category: string): string {
  return `sketch-${category.toLowerCase().replace(/\s+/g, "-")}`;
}

/** The six looks of the mockup, fresh each call. */
export function sampleRangeLooks(): RangeLook[] {
  return ROWS.map((row) => {
    const look = emptyLook();
    for (const [slot, value] of Object.entries(row) as [GarmentSlot, NonNullable<Row[GarmentSlot]>][]) {
      const [category, length, fabric, color] = value;
      const cell: RangeCell = {
        sketch_item_id: sketchId(category),
        category,
        length,
        color: { ...color },
        fabric,
        material_id: null,
      };
      look.cells[slot] = cell;
    }
    return look;
  });
}
