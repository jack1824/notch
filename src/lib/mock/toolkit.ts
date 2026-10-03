import type { Colorway } from "../colorway/types";
import type { CraftDoc } from "../crafts/types";
import type { Material } from "../materials/types";
import { PLACEHOLDER_PARTNERS } from "../print/partners";
import type { PrintPartner } from "../print/types";
import { sampleRangeLooks } from "../range/sample";
import type { GarmentSlot, RangeLook } from "../range/types";
import type { Repeat } from "../repeat/types";
import type { Sample } from "../samples/types";
import type { FittingRow, RangePlanRow } from "../types";
import { presetDraft } from "../weave/presets";
import type { WeaveDraft } from "../weave/types";
import { COLORS as C } from "./colors";
import { ID } from "./ids";
import { SHOWCASE_ID } from "./showcase";

// The toolkit's demo rows (step 3, docs/DATA_MODEL.md "The local store"), so each tool opens
// on something real, consistent with the v2 mockups (docs/mockups/README-v2.md):
//
// - Aditi (Textile design): the Bagru flower in a 28 cm half-drop on Monsoon (its Repeats,
//   colorways and weaves stage says so; the Repeat Maker's fit check offers 28 cm for full
//   tiles on 112 cm fabric, RepeatMaker.dc.html), its "Laterite" colorway
//   (Colorways.dc.html), the 2/2 twill with a madder stripe on Kora cotton
//   (WeaveStudio.dc.html), two samples (SampleLog.dc.html: "Madder on khadi, test 4" and the
//   kora 2/2 twill) and the Dabu study with its placeholders as the mockup has them
//   (CraftDoc.dc.html): no artisan names, dates or motif meanings are made up.
// - Kabir (Fashion design): the six looks of Indigo workwear (RangePlanner.dc.html, through
//   sampleRangeLooks), its fabrics and one trim, and two fittings of look 4, the chore coat
//   (FitLog.dc.html: fit 1's issues and fit 2's changes).
//
// They point only at rows the seed already has (the motif is the Ajrakh board the Monsoon
// motif stage links, the kora swatch is the kora sample's photo), so the step 3 migration can
// add them to an existing store without adding anything to the student's Swatchbook. The
// range has no sketches yet (the mockup's are drawings, not items): cells keep their sketch
// empty. Suppliers are left empty rather than invented; prices are the student's own
// figures, in rupees per unit.
//
// print_partners holds the mockup's bracketed placeholders only (src/lib/print/partners.ts),
// never invented businesses, until N6's Chennai pilot partners are added.

const MONSOON = ID.project.monsoon;
const KORA = SHOWCASE_ID.project.kora;
const INDIGO_WORKWEAR = SHOWCASE_ID.project.kabirIndigo;
const T = ID.toolkit;

export const repeats: Repeat[] = [
  {
    id: T.bagruRepeat,
    owner_id: ID.aditi,
    project_id: MONSOON,
    motif_item_id: ID.item.ajrakh,
    layout: "half_drop",
    offset_x_pct: 0,
    offset_y_pct: 50,
    tile_w_cm: 28,
    tile_h_cm: 28,
    dpi: 300,
    settings: { scale: 100, rotation: 0, spacing: 0, background: C.rawKhadi.hex, fabric_width_cm: 112 },
    output_item_id: null,
    preflight: null,
    created_at: "2026-08-12T16:20:00+05:30",
  },
];

export const colorways: Colorway[] = [
  {
    id: T.lateriteColorway,
    owner_id: ID.aditi,
    project_id: MONSOON,
    source_item_id: ID.item.ajrakh,
    repeat_id: T.bagruRepeat,
    name: "Laterite",
    // The "Laterite" card: raw khadi ground to sand, madder petals to rust, monsoon grey leaf to wet stone.
    palette: [{ ...C.sand }, { ...C.rust }, { ...C.wetStone }],
    output_item_id: null,
    created_at: "2026-08-14T11:05:00+05:30",
  },
];

export const weaveDrafts: WeaveDraft[] = [
  {
    ...presetDraft("twill22"),
    id: T.koraTwill,
    owner_id: ID.aditi,
    project_id: KORA,
    name: "Kora 2/2 twill, madder stripe",
    created_at: "2026-09-20T15:40:00+05:30",
    updated_at: "2026-09-24T18:10:00+05:30",
  },
];

const sampleBase = {
  owner_id: ID.aditi,
  yarn_count: null,
  gsm: null,
  dye: null,
  recipe: [],
  mordant: null,
  wash_test: null,
  notes: null,
  tags: [],
} satisfies Partial<Sample>;

export const samples: Sample[] = [
  {
    ...sampleBase,
    id: T.madderSample,
    title: null,
    project_id: MONSOON,
    stage: "sampling",
    photo_item_ids: [],
    technique: "block_print",
    fibre: "Cotton khadi",
    yarn_count: "60s",
    gsm: 110,
    dye: "Madder root, 30% WOF",
    recipe: [
      { step: "Mordant", ingredient: "Alum", amount: 10, unit: "% WOF", temp_c: null, minutes: null },
      { step: "Dye bath", ingredient: "Madder root", amount: 30, unit: "% WOF", temp_c: 70, minutes: 60 },
    ],
    mordant: "Alum, 10% WOF",
    wash_test: "Noticeable fading after 3 washes. Next: try a tannin pre-mordant.",
    notes: "Madder on khadi, test 4.",
    tags: ["Natural dye"],
    created_at: "2026-08-28T17:30:00+05:30",
  },
  {
    ...sampleBase,
    id: T.koraSample,
    title: null,
    project_id: KORA,
    stage: "develop",
    photo_item_ids: [ID.item.koraSwatch],
    technique: "woven",
    fibre: "Kora cotton",
    notes: 'From the weave draft "Kora 2/2 twill, madder stripe": 40 ends and 36 picks per inch.',
    tags: ["Handloom"],
    created_at: "2026-09-25T12:15:00+05:30",
  },
];

export const craftDocs: CraftDoc[] = [
  {
    id: T.dabuStudy,
    owner_id: ID.aditi,
    project_id: MONSOON,
    craft: "Dabu mud-resist printing",
    region: "Rajasthan",
    cluster: "Bagru",
    visited_on: null,
    added_to_portfolio: false,
    artisans: [
      { name: "[Artisan name]", role: "Master printer", consent: true, credit_as: "" },
      { name: "[Artisan name]", role: "Dyer", consent: true, credit_as: "" },
      { name: "[Artisan name]", role: "Block carver", consent: false, credit_as: "" },
    ],
    tools: "",
    steps: [
      { title: "Preparing the cloth", notes: "[Notes from the visit: washing, softening and pre-treatment, as explained by the artisans]", photo_item_ids: [] },
      { title: "Printing the outline", notes: "[Notes: which blocks, colors, and order of printing]", photo_item_ids: [] },
      { title: "Applying the dabu resist", notes: "[Notes: how the mud paste is prepared and applied, and why]", photo_item_ids: [] },
      { title: "Dyeing", notes: "[Notes: dye, number of dips, drying between dips]", photo_item_ids: [] },
      { title: "Washing and finishing", notes: "[Notes: washing off the resist, sun drying]", photo_item_ids: [] },
    ],
    motifs: [
      { item_id: null, name: "", meaning_as_told: "[as told by the artisan]" },
      { item_id: null, name: "", meaning_as_told: "[as told by the artisan]" },
      { item_id: null, name: "", meaning_as_told: "[as told by the artisan]" },
    ],
    interventions: "",
    created_at: "2026-07-01T10:00:00+05:30",
  },
];

export const materials: Material[] = [
  {
    id: T.denim,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    kind: "fabric",
    name: "Denim",
    swatch_item_id: null,
    supplier: null,
    city: null,
    unit_price: 380,
    unit: "m",
    qty_per_look: { "1": 1.4, "2": 3.1, "3": 3.2, "4": 4, "5": 3.9, "6": 3.6 },
    notes: "Indigo-dyed cotton, full width used for the zero-waste lays.",
  },
  {
    id: T.denim10oz,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    kind: "fabric",
    name: "Denim 10oz",
    swatch_item_id: null,
    supplier: null,
    city: null,
    unit_price: 420,
    unit: "m",
    qty_per_look: { "1": 1.8 },
    notes: null,
  },
  {
    id: T.chambray,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    kind: "fabric",
    name: "Chambray",
    swatch_item_id: null,
    supplier: null,
    city: null,
    unit_price: 310,
    unit: "m",
    qty_per_look: { "4": 1.8 },
    notes: null,
  },
  {
    id: T.unbleached,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    kind: "fabric",
    name: "Unbleached",
    swatch_item_id: null,
    supplier: null,
    city: null,
    unit_price: 190,
    unit: "m",
    qty_per_look: { "5": 2 },
    notes: "Unbleached cotton for the overshirt.",
  },
  {
    id: T.buttons,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    kind: "trim",
    name: "Metal shank buttons, 17 mm",
    swatch_item_id: null,
    supplier: null,
    city: null,
    unit_price: 12,
    unit: "piece",
    qty_per_look: { "1": 7, "2": 5, "4": 13, "5": 13, "6": 10 },
    notes: null,
  },
];

/** The mockup's six looks, with no sketch yet and each fabric linked to its materials row. */
function indigoLooks(): RangeLook[] {
  return sampleRangeLooks().map((look) => {
    for (const slot of Object.keys(look.cells) as GarmentSlot[]) {
      const cell = look.cells[slot];
      if (!cell) continue;
      cell.sketch_item_id = null;
      cell.material_id = materials.find((material) => material.name === cell.fabric)?.id ?? null;
    }
    return look;
  });
}

export const rangePlans: RangePlanRow[] = [
  {
    project_id: INDIGO_WORKWEAR,
    owner_id: SHOWCASE_ID.kabir,
    looks: indigoLooks(),
    updated_at: "2026-09-02T19:00:00+05:30",
  },
];

export const fittings: FittingRow[] = [
  {
    id: T.choreCoatFit1,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    look_no: 4,
    fit_no: 1,
    fitted_on: "2026-09-08",
    photo_item_ids: [],
    issues:
      "Shoulder too wide, drops 3 cm past the shoulder point\nSleeve twists forward at the elbow\nPocket placement too low to reach tools",
    changes: "",
    next_steps: "Recut the shoulder and sleeve in muslin for fit 2.",
    measured: {},
  },
  {
    id: T.choreCoatFit2,
    owner_id: SHOWCASE_ID.kabir,
    project_id: INDIGO_WORKWEAR,
    look_no: 4,
    fit_no: 2,
    fitted_on: "2026-09-19",
    photo_item_ids: [],
    issues: "",
    changes: "Shoulder reduced by 2 cm each side\nSleeve rotated 1.5 cm forward at the cap\nPocket raised 4 cm",
    next_steps: "Cut fit 3 in the denim.",
    measured: {},
  },
];

/** The partner picker's placeholders, as rows. */
export function placeholderPartners(): PrintPartner[] {
  return structuredClone([...PLACEHOLDER_PARTNERS]);
}
