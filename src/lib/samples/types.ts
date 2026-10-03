import type { StageKey, Timestamp, UUID } from "../types";

// Types for the Sample Log (docs/BRANCH_AI_PLAN.md §4.4, lines 125-128; docs/SCREENS.md §17,
// lines 247-251; mockup docs/mockups/SampleLog.dc.html). One record per physical sample the
// student made, building into a four-year library. The record matches the `samples` table
// (docs/DATA_MODEL.md, lines 230-244; plan §8, "Data model additions"), keys snake_case like
// src/lib/types.ts.
//
// Choices the data model leaves open, made here:
// - `recipe` rows are ordered steps of the dye recipe: what is done, what goes in, how much,
//   how hot and how long. The mockup's "Bath: 60 min at 70 C" (SampleLog.dc.html:64) is one
//   such row (step "Bath", 60 minutes, 70 °C).
// - `mordant` and `dye` stay free text as the table has them ("Alum, 10% WOF",
//   SampleLog.dc.html:62-63); the recipe holds the measured version.
//
// Differences from the mockup, where the plan is followed (README-v2.md, line 5):
// - The table has no title column, but every card and the detail pane show one ("Madder on
//   khadi, test 4", SampleLog.dc.html:45 and 56). sampleTitle() takes the first photo's item
//   title, else writes one from the technique and fibre. Adding `title text null` to the
//   table would let the student name a sample directly: an open decision for N2's migration.
// - The mockup's wash test is three color chips (before, after 3 and after 5 washes,
//   SampleLog.dc.html:68-69); the table has `wash_test text`. The chips need photos, which
//   `photo_item_ids` can hold; which photo is which wash is not recorded yet.

/** The plan's techniques (§4.4): woven, block print, screen print, digital print, dyed, embroidered, other. */
export type SampleTechnique = "woven" | "block_print" | "screen_print" | "digital_print" | "dyed" | "embroidered" | "other";

/** Units a recipe amount can have. % WOF is percent of the weight of fabric, the dyer's usual measure. */
export type RecipeUnit = "% WOF" | "g" | "g/L" | "ml" | "ml/L" | "L";

/** One step of a dye recipe. Every field but `step` may be left empty. */
export interface RecipeRow {
  /** What is done: "Scour", "Mordant", "Dye bath", "Rinse". */
  step: string;
  /** What goes in: "Madder root", "Alum". */
  ingredient: string | null;
  amount: number | null;
  unit: RecipeUnit | null;
  /** °C */
  temp_c: number | null;
  minutes: number | null;
}

/** A row of the `samples` table. */
export interface Sample {
  id: UUID;
  owner_id: UUID;
  /** The student's title, up to 120 characters; null shows the technique and fibre (step 5). */
  title: string | null;
  project_id: UUID | null;
  /** The stage key it belongs to ("sampling"); only with a project. */
  stage: StageKey | null;
  /** Item ids of its photos, the first one on the card. */
  photo_item_ids: UUID[];
  technique: SampleTechnique;
  /** Free text: "Cotton khadi", "Tussar silk". */
  fibre: string | null;
  /** As the student writes it: "60s", "2/40s", "20 Nm". */
  yarn_count: string | null;
  /** Grams per square metre. */
  gsm: number | null;
  /** "Madder root, 30% WOF" */
  dye: string | null;
  recipe: RecipeRow[];
  /** "Alum, 10% WOF" */
  mordant: string | null;
  /** The wash test result: "Noticeable fading after 3 washes." */
  wash_test: string | null;
  notes: string | null;
  tags: string[];
  created_at: Timestamp;
}

/** What the "Log a sample" form edits: a sample before it has an id, owner and date. Without a title, it keeps the one it has (or none). */
export type SampleDraft = Omit<Sample, "id" | "owner_id" | "created_at" | "title"> & { title?: string | null };
