import type { Item, PaletteColor } from "../types";
import type { Sample } from "./types";

// The Sample Log mockup's eight cards and its detail pane (docs/mockups/SampleLog.dc.html:45-71)
// as records, for the tests. Not imported by the app; the store's seed is not part of this
// engine. Fibres are chosen so the fibre chips come out as the mockup's Cotton, Silk, Khadi.

export const MONSOON_ID = "00000000-0000-4000-8000-000000000201";
export const KOLAM_ID = "00000000-0000-4000-8000-000000000202";
const OWNER = "00000000-0000-4000-8000-000000000101";

const color = (name: string, hex: string): PaletteColor => ({ name, hex });

export function photo(id: string, title: string, palette: PaletteColor[]): Item {
  return {
    id,
    owner_id: OWNER,
    kind: "image",
    title,
    note: null,
    alt_text: null,
    storage_path: null,
    cutout_path: null,
    url: null,
    credit: null,
    licence: null,
    source_ref: null,
    source: "camera",
    source_label: null,
    palette,
    tags: palette.map((c) => c.name),
    width: 1200,
    height: 1200,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-01T10:00:00+05:30",
  };
}

const base = {
  owner_id: OWNER,
  title: null,
  stage: null,
  yarn_count: null,
  gsm: null,
  dye: null,
  recipe: [],
  mordant: null,
  wash_test: null,
  notes: null,
  tags: [],
} satisfies Partial<Sample>;

export const PHOTOS: Item[] = [
  photo("p1", "Madder on khadi, test 4", [color("Madder red", "#8E3328"), color("Raw khadi", "#E6DCC8")]),
  photo("p2", "Laterite, kashish mordant", [color("Laterite", "#B7793F")]),
  photo("p3", "Indigo vat, 6 dips", [color("Indigo", "#2E3A87")]),
  photo("p4", "Kora, 2/2 twill", [color("Kora", "#D2B48C")]),
  photo("p5", "Iron grey overprint", [color("Monsoon grey", "#6F7479")]),
  photo("p6", "Turmeric, alum mordant", [color("Turmeric", "#C9A227")]),
  photo("p7", "Warp stripe study", [color("Indigo", "#2E3A87"), color("Raw khadi", "#E6DCC8")]),
  photo("p8", "Kantha running stitch", [color("Raw khadi", "#E6DCC8")]),
];

/** The selected card, with the detail pane's values (SampleLog.dc.html:55-71). */
export const MADDER_TEST: Sample = {
  ...base,
  id: "s1",
  project_id: MONSOON_ID,
  stage: "sampling",
  photo_item_ids: ["p1"],
  technique: "block_print",
  fibre: "Cotton khadi",
  yarn_count: "60s",
  gsm: 110,
  mordant: "Alum, 10% WOF",
  dye: "Madder root, 30% WOF",
  recipe: [{ step: "Bath", ingredient: null, amount: null, unit: null, temp_c: 70, minutes: 60 }],
  wash_test: "Noticeable fading after 3 washes. Next: try a tannin pre-mordant.",
  tags: ["Natural dye"],
  created_at: "2026-09-12T11:00:00+05:30",
};

export const SAMPLES: Sample[] = [
  MADDER_TEST,
  { ...base, id: "s2", project_id: MONSOON_ID, photo_item_ids: ["p2"], technique: "dyed", fibre: "Tussar silk", created_at: "2026-09-10T10:00:00+05:30" },
  { ...base, id: "s3", project_id: MONSOON_ID, photo_item_ids: ["p3"], technique: "dyed", fibre: "Cotton", tags: ["Resist"], created_at: "2026-08-20T10:00:00+05:30" },
  { ...base, id: "s4", project_id: null, photo_item_ids: ["p4"], technique: "woven", fibre: "Kora cotton", tags: ["Handloom"], created_at: "2025-11-02T10:00:00+05:30" },
  { ...base, id: "s5", project_id: MONSOON_ID, photo_item_ids: ["p5"], technique: "block_print", fibre: "Silk", created_at: "2026-07-15T10:00:00+05:30" },
  { ...base, id: "s6", project_id: KOLAM_ID, photo_item_ids: ["p6"], technique: "dyed", fibre: "Mulberry silk", created_at: "2026-08-30T10:00:00+05:30" },
  { ...base, id: "s7", project_id: null, photo_item_ids: ["p7"], technique: "woven", fibre: "Cotton", created_at: "2024-03-05T10:00:00+05:30" },
  { ...base, id: "s8", project_id: null, photo_item_ids: ["p8"], technique: "embroidered", fibre: "cotton", created_at: "2023-12-01T10:00:00+05:30" },
];
