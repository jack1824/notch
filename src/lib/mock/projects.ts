import type { Project, ProjectStage } from "../types";
import { COLORS as C } from "./colors";
import { ID } from "./ids";
import { stagesFromTemplate } from "./stages";

// Aditi's projects in progress. She is the Textile Design student (docs/mockups/README-v2.md),
// so since B0 her projects use the Textile Design template (8 stages, src/lib/disciplines).
// Names, colors, palettes and the due date come from docs/mockups/Studio.dc.html; Monsoon's
// description, mood board chapter, published and verified state from Portfolio.dc.html; its
// Textile stages from Assistant.dc.html. Her third active project is "Kora cotton, woven"
// (src/lib/mock/showcase.ts), at stage 5 as WeaveStudio.dc.html shows; "Indigo workwear, zero
// waste" is Kabir's, the Fashion Design student.
//
// Monsoon is published, so every chapter has content (SCREENS.md shows only stages with
// content). Mapped from the first seven-stage mock: the research, mood board and fabric text
// moved to Research and craft study, Mood and color, and Sampling; the tech pack (look 3) now
// sits in Application, the stage whose tools include the tech pack builder, with its
// checklist. Motif development and Repeats, colorways and weaves are ours, after the Repeat
// Maker and Colorway Studio mockups (the Bagru flower in a 28 cm half-drop, landing.html). The
// first mock's "31 sketches, 6 selected looks" has no Textile stage and is gone. Final
// collection holds the hero photo and is not done, so the project is at stage 7 of 8.
//
// Reference counts on Today come from project_items, not the mockups' 42 and 28: only real
// numbers are shown. The look counts (6, 4) are the student's own plan (look_count).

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
    discipline: "textile_design",
    show_ai_log: true,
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
    discipline: "textile_design",
    show_ai_log: true,
    created_at: "2026-08-04T10:00:00+05:30",
    updated_at: "2026-09-27T18:30:00+05:30",
  },
];

export const projectStages: ProjectStage[] = [
  ...stagesFromTemplate(ID.project.monsoon, ID.stageBase.monsoon, "textile_design", {
    brief: {
      completed_at: "2026-06-10T17:00:00+05:30",
      body: "Everyday clothes for the monsoon, made without synthetics. Khadi breathes in the damp and dries overnight, and every print has to last a season of washing. Written with my mentor in June.",
    },
    research: {
      completed_at: "2026-07-05T17:00:00+05:30",
      body: "42 references across climate, craft and architecture.",
    },
    mood: {
      completed_at: "2026-07-22T17:00:00+05:30",
      title: "Wet earth, rust and the first grey sky",
      body: "The palette came from laterite walls in Kerala after rain. I kept to four natural dyes so every print could be reproduced by the Bagru printers without chemical fixing.",
    },
    motif: {
      completed_at: "2026-08-04T17:00:00+05:30",
      body: "A flower from a Bagru block, traced and redrawn as the collection's one motif.",
    },
    develop: {
      completed_at: "2026-08-18T17:00:00+05:30",
      body: "The Bagru flower in a 28 cm half-drop, recolored in the four dyes of the palette.",
    },
    sampling: {
      completed_at: "2026-08-30T17:00:00+05:30",
      body: "Khadi sampled, four natural dye tests finished.",
    },
    application: {
      checklist: [
        { label: "Front and back flats", done: true },
        { label: "Measurement chart", done: true },
        { label: "Bill of materials", done: false },
        { label: "Print placement guide", done: false },
      ],
    },
  }),
  ...stagesFromTemplate(ID.project.kolam, ID.stageBase.kolam, "textile_design", {
    brief: { completed_at: "2026-08-08T17:00:00+05:30" },
    research: { completed_at: "2026-08-25T17:00:00+05:30" },
    mood: { completed_at: "2026-09-14T17:00:00+05:30" },
    // What is ticked is on the stage: the turmeric yarn swatch (project-items.ts).
    motif: {
      checklist: [
        { label: "Dot grids traced from the morning kolam", done: true },
        { label: "Yarn colors matched to the palette", done: true },
        { label: "A motif chosen for development", done: false },
      ],
    },
  }),
];
