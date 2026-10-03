import type { DateString, Timestamp, UUID } from "../types";

// Types for the Craft Cluster Documenter, "Craft studies" in the sidebar (docs/BRANCH_AI_PLAN.md
// §4.5, lines 130-134; docs/SCREENS.md §19, lines 260-266; mockup docs/mockups/CraftDoc.dc.html).
// A structured record of a craft cluster visit, written with the artisans: who they are and
// how they want to be credited, the process step by step, the tools and materials, the motifs
// and what they mean as the artisans told it, and the student's proposed interventions. The
// record matches the `craft_docs` table (docs/DATA_MODEL.md, lines 246-263; plan §8, "Data
// model additions"), keys snake_case like src/lib/types.ts.
//
// Choices the data model leaves open, made here:
// - Each step has a title as well as notes and photos: the mockup names every step
//   ("Preparing the cloth", CraftDoc.dc.html:47-51). Steps are in the order of the array.
// - A motif's `item_id` may be null: a motif can be written down before its photo is added.
// - Empty text means not written yet; the UI shows the placeholders in placeholders.ts.

/** One artisan the student worked with (DATA_MODEL: `[{ name, role, consent, credit_as }]`). */
export interface Artisan {
  name: string;
  /** "Master printer", "Dyer", "Block carver". */
  role: string;
  /**
   * Whether consent to be shown publicly was recorded. False until the student records it;
   * artisans without it never appear on public pages (plan §4.5, line 132).
   */
  consent: boolean;
  /** How they want to be credited, in their words. Shown publicly instead of the name. */
  credit_as: string;
}

/** One step of the process, in order. */
export interface CraftStep {
  title: string;
  /** What the artisans showed or told, in their words where possible. */
  notes: string;
  photo_item_ids: UUID[];
}

/** A motif recorded at the cluster (DATA_MODEL: `[{ item_id, name, meaning_as_told }]`). */
export interface CraftMotif {
  item_id: UUID | null;
  name: string;
  /** Its meaning as the artisans told it. Never written by the Assistant. */
  meaning_as_told: string;
}

/** A row of the `craft_docs` table. */
export interface CraftDoc {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  /** "Dabu mud-resist printing" */
  craft: string;
  /** "Rajasthan" */
  region: string;
  /** "Bagru" */
  cluster: string;
  visited_on: DateString | null;
  artisans: Artisan[];
  /** Tools and materials, free text. */
  tools: string;
  steps: CraftStep[];
  motifs: CraftMotif[];
  /** The student's proposed design interventions. */
  interventions: string;
  /**
   * The student chose to show it as a chapter of the project's public page (step 5). It shows
   * only while it also passes the publish checks (canPublish), and only consenting artisans.
   */
  added_to_portfolio: boolean;
  created_at: Timestamp;
}
