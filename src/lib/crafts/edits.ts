import type { Timestamp, UUID } from "../types";
import type { Artisan, CraftDoc, CraftMotif, CraftStep } from "./types";

// Starting a craft study and the small edits its buttons make ("Add a step",
// CraftDoc.dc.html:36; reordering steps, which are ordered, docs/BRANCH_AI_PLAN.md §4.5,
// line 131). Pure: each returns a new record. New things start empty, never with invented
// content: the UI shows the placeholders (placeholders.ts) until the student writes, and a new
// artisan starts without consent until the student records it.

export interface CraftDocIds {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  created_at: Timestamp;
}

/** A blank craft study for a project. */
export function newCraftDoc(ids: CraftDocIds): CraftDoc {
  return {
    ...ids,
    craft: "",
    region: "",
    cluster: "",
    visited_on: null,
    added_to_portfolio: false,
    artisans: [],
    tools: "",
    steps: [],
    motifs: [],
    interventions: "",
  };
}

/** A new artisan: nothing written, consent not recorded. */
export function newArtisan(): Artisan {
  return { name: "", role: "", consent: false, credit_as: "" };
}

/** A new step with the student's title, if they typed one. */
export function newStep(title = ""): CraftStep {
  return { title, notes: "", photo_item_ids: [] };
}

/** A new motif, from its photo when there is one. Its meaning waits for the artisans' words. */
export function newMotif(itemId: UUID | null = null, name = ""): CraftMotif {
  return { item_id: itemId, name, meaning_as_told: "" };
}

/** "Add a step": a new step at the end. */
export function addStep(doc: CraftDoc, title = ""): CraftDoc {
  return { ...doc, steps: [...doc.steps, newStep(title)] };
}

/** Moves a step to a new place (indexes clamped); the same record when nothing moves. */
export function moveStep(doc: CraftDoc, from: number, to: number): CraftDoc {
  const last = doc.steps.length - 1;
  if (from < 0 || from > last) return doc;
  const target = Math.min(last, Math.max(0, to));
  if (target === from) return doc;
  const steps = [...doc.steps];
  const [step] = steps.splice(from, 1);
  steps.splice(target, 0, step);
  return { ...doc, steps };
}
