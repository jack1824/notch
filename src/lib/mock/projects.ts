import { STAGES } from "../constants";
import type { ChecklistItem, Project, ProjectStage, StageKey } from "../types";
import { COLORS as C } from "./colors";
import { ID, mockId } from "./ids";

// Aditi's three projects, from docs/mockups/Studio.dc.html (names, colors, palettes, stage
// reached, due date), Workbench.dc.html (Monsoon's stages and tech pack checklist) and
// Portfolio.dc.html (Monsoon's description, mood board chapter, published and verified).
// Kolam and Indigo workwear have no description or checklist in the mockups; those lines
// are ours, kept short. Monsoon is published with a final-look photo as its hero, so it
// passes the publish rule in SCREENS.md.
//
// Progress (src/lib/progress.ts) comes out as the mockups draw it: Monsoon 5 done + 2 of 4
// = 79%, Kolam 3 + 2 of 4 = 50%, Indigo workwear 1 + 2 of 4 = 21%.

export const projects: Project[] = [
  {
    id: ID.project.monsoon,
    owner_id: ID.aditi,
    title: "Monsoon, reworked in khadi",
    slug: "monsoon-reworked-in-khadi",
    description: "Graduation collection, six looks. Hand-block printed in Bagru with natural dyes.",
    color: C.madderRed.hex,
    palette: [C.madderRed, C.laterite, C.monsoonGrey, C.rawKhadi],
    template: "editorial",
    due_date: "2026-10-14",
    sort_order: 1,
    status: "active",
    published_at: "2026-09-12T11:00:00+05:30",
    verified_at: "2026-09-20T15:00:00+05:30",
    hero_item_id: ID.item.monsoonFinal,
    created_at: "2026-06-02T10:00:00+05:30",
    updated_at: "2026-09-28T22:10:00+05:30",
  },
  {
    id: ID.project.kolam,
    owner_id: ID.aditi,
    title: "Kolam, knitted",
    slug: "kolam-knitted",
    description: "Knitwear built on the geometry of kolam.",
    color: C.templeOchre.hex,
    palette: [C.turmeric, C.riceWhite, C.templeOchre, C.kumkum],
    template: "editorial",
    due_date: null,
    sort_order: 2,
    status: "active",
    published_at: null,
    verified_at: null,
    hero_item_id: null,
    created_at: "2026-08-04T10:00:00+05:30",
    updated_at: "2026-09-27T18:30:00+05:30",
  },
  {
    id: ID.project.indigo,
    owner_id: ID.aditi,
    title: "Indigo workwear, zero waste",
    slug: "indigo-workwear-zero-waste",
    description: "Zero-waste workwear cut from indigo-dyed cotton.",
    color: C.indigo.hex,
    palette: [C.indigo, C.fadedDenim, C.unbleached, C.rustThread],
    template: "editorial",
    due_date: null,
    sort_order: 3,
    status: "active",
    published_at: null,
    verified_at: null,
    hero_item_id: null,
    created_at: "2026-09-08T10:00:00+05:30",
    updated_at: "2026-09-29T09:15:00+05:30",
  },
];

type StageDetails = Partial<Pick<ProjectStage, "title" | "body" | "completed_at">> & {
  checklist?: ChecklistItem[];
};

/** The seven stage rows every project gets, with per-stage details layered on. */
function stagesFor(
  projectId: string,
  firstId: number,
  details: Partial<Record<StageKey, StageDetails>>,
): ProjectStage[] {
  return STAGES.map(({ key, position }) => ({
    id: mockId(firstId + position - 1),
    project_id: projectId,
    stage: key,
    position,
    title: details[key]?.title ?? null,
    body: details[key]?.body ?? null,
    completed_at: details[key]?.completed_at ?? null,
    checklist: details[key]?.checklist ?? [],
  }));
}

export const projectStages: ProjectStage[] = [
  ...stagesFor(ID.project.monsoon, ID.stageBase.monsoon, {
    brief: { completed_at: "2026-06-10T17:00:00+05:30" },
    research: { completed_at: "2026-07-05T17:00:00+05:30" },
    moodboard: {
      completed_at: "2026-07-22T17:00:00+05:30",
      title: "Wet earth, rust and the first grey sky",
      body: "The palette came from laterite walls in Kerala after rain. I kept to four natural dyes so every print could be reproduced by the Bagru printers without chemical fixing.",
    },
    sketches: { completed_at: "2026-08-09T17:00:00+05:30" },
    fabric: { completed_at: "2026-08-30T17:00:00+05:30" },
    techpack: {
      checklist: [
        { label: "Front and back flats", done: true },
        { label: "Measurement chart", done: true },
        { label: "Bill of materials", done: false },
        { label: "Print placement guide", done: false },
      ],
    },
  }),
  ...stagesFor(ID.project.kolam, ID.stageBase.kolam, {
    brief: { completed_at: "2026-08-08T17:00:00+05:30" },
    research: { completed_at: "2026-08-25T17:00:00+05:30" },
    moodboard: { completed_at: "2026-09-14T17:00:00+05:30" },
    sketches: {
      checklist: [
        { label: "Line-up of all looks", done: true },
        { label: "Stitch and pattern swatches", done: true },
        { label: "Choose the final looks", done: false },
        { label: "Review with your mentor", done: false },
      ],
    },
  }),
  ...stagesFor(ID.project.indigo, ID.stageBase.indigo, {
    brief: { completed_at: "2026-09-15T17:00:00+05:30" },
    research: {
      checklist: [
        { label: "Zero-waste pattern references", done: true },
        { label: "Workwear archive", done: true },
        { label: "Fabric sourcing notes", done: false },
        { label: "Research summary", done: false },
      ],
    },
  }),
];
