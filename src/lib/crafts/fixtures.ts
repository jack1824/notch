import type { CraftDoc } from "./types";

// The craft study the mockup shows (docs/mockups/CraftDoc.dc.html:31-66), for the tests. Its
// placeholders stay placeholders: no names, dates or meanings are made up (README-v2.md,
// lines 47-50). Not imported by the app.

export const DABU: CraftDoc = {
  id: "00000000-0000-4000-8000-000000000901",
  owner_id: "00000000-0000-4000-8000-000000000101",
  project_id: "00000000-0000-4000-8000-000000000201",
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
};

/** The same study once the student has written everything in. Names are stand-ins, not real people. */
export const DABU_WRITTEN: CraftDoc = {
  ...DABU,
  visited_on: "2026-06-20",
  artisans: [
    { name: "Artisan A", role: "Master printer", consent: true, credit_as: "Artisan A, master printer, Bagru" },
    { name: "Artisan B", role: "Dyer", consent: true, credit_as: "Artisan B" },
    { name: "[Artisan name]", role: "[role]", consent: false, credit_as: "" },
  ],
  tools: "Teak blocks, mud paste of clay, lime and gum, sawdust.",
  steps: DABU.steps.map((step, i) => ({ ...step, notes: `What the artisans showed in step ${i + 1}, in their words.` })),
  motifs: [
    { item_id: null, name: "Motif one", meaning_as_told: "What the master printer said it means." },
    { item_id: null, name: "Motif two", meaning_as_told: "The artisans did not share a meaning for this motif." },
  ],
  interventions: "A lighter outline block, so the resist holds on khadi.",
};
