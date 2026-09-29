import { STAGES } from "../constants";
import type { ChecklistItem, Project, ProjectStage, StageKey } from "../types";
import { COLORS as C } from "./colors";
import { ID, mockId } from "./ids";

// Aditi's three projects, from docs/mockups/Studio.dc.html (names, colors, palettes, stage
// reached, due date), Workbench.dc.html (Monsoon's stage sentences and tech pack checklist)
// and Portfolio.dc.html (Monsoon's description, mood board chapter, published and
// verified). Kolam and Indigo workwear have no description or checklist in the mockups;
// those lines are ours, kept short.
//
// Monsoon is published, so every chapter has content (SCREENS.md shows only stages with
// content): the research, sketches and fabric bodies are the Workbench stage sentences, the
// tech pack chapter is the look 3 tech pack, and Final looks holds the hero photo. The
// brief is ours: its Workbench sentence is a status, and the description already sits under
// the title, so the chapter says what the collection set out to do. Final looks is not
// marked done, so the project stays at stage 6.
//
// Reference counts on Today come from project_items (5, 2 and 2), not the mockups' 42, 28
// and 11: only real numbers are shown. The look counts (6, 4, none) are the student's own
// plan (look_count), as on Today in the mockup. Progress (src/lib/progress.ts) is 78.6%, 50%
// and 21.4%, within a point of the mockups' 78%, 50% and 22%.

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
    look_count: 6,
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
    look_count: 4,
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
    look_count: null,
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
    brief: {
      completed_at: "2026-06-10T17:00:00+05:30",
      body: "Everyday clothes for the monsoon, made without synthetics. Khadi breathes in the damp and dries overnight, and every print has to last a season of washing. Written with my mentor in June.",
    },
    research: {
      completed_at: "2026-07-05T17:00:00+05:30",
      body: "42 references across climate, craft and architecture.",
    },
    moodboard: {
      completed_at: "2026-07-22T17:00:00+05:30",
      title: "Wet earth, rust and the first grey sky",
      body: "The palette came from laterite walls in Kerala after rain. I kept to four natural dyes so every print could be reproduced by the Bagru printers without chemical fixing.",
    },
    sketches: {
      completed_at: "2026-08-09T17:00:00+05:30",
      body: "31 sketches, 6 selected looks.",
    },
    fabric: {
      completed_at: "2026-08-30T17:00:00+05:30",
      body: "Khadi sampled, four natural dye tests finished.",
    },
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
    // What is ticked is on the stage: the turmeric yarn swatch (project-items.ts). The
    // line-up is still to draw.
    sketches: {
      checklist: [
        { label: "Stitch and pattern swatches", done: true },
        { label: "Yarn colors matched to the palette", done: true },
        { label: "Line-up of all looks", done: false },
        { label: "Choose the final looks", done: false },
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
