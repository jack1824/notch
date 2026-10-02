import type { UUID } from "../types";
import { formatNumber, RECIPE_UNITS } from "./recipe";
import { TECHNIQUES } from "./library";
import type { RecipeRow, SampleDraft, SampleTechnique } from "./types";

// The "Log a sample" form (docs/SCREENS.md §17, line 251: "photos, technique, fibre, yarn
// count, GSM, dye, a recipe table (structured rows), mordant, wash test result and notes,
// tags, linked project and stage"; docs/BRANCH_AI_PLAN.md §4.4, line 126). A fresh draft, the
// clean-up before saving, and the checks, each with a message that says what to do
// (CLAUDE.md copy rules). Only the technique is required: logging a sample takes one tap
// ("Saving takes one tap", CLAUDE.md product rules), the rest can come later.
//
// Also the Weave Draft Studio's "Save to Sample Log" (WeaveStudio.dc.html:95): a woven
// sample drafted from a weave draft.

/** A blank sample: woven unless the form says otherwise, nothing else filled. */
export function newSampleDraft(init: Partial<SampleDraft> = {}): SampleDraft {
  return {
    project_id: null,
    stage: null,
    photo_item_ids: [],
    technique: "woven",
    fibre: null,
    yarn_count: null,
    gsm: null,
    dye: null,
    recipe: [],
    mordant: null,
    wash_test: null,
    notes: null,
    tags: [],
    ...init,
  };
}

/** A blank recipe row for "Add a step". */
export function newRecipeRow(step = ""): RecipeRow {
  return { step, ingredient: null, amount: null, unit: null, temp_c: null, minutes: null };
}

const text = (value: string | null | undefined): string | null => {
  const trimmed = value?.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed : null;
};

/** Tags trimmed, empty ones dropped, each once (the first spelling kept, case ignored). */
export function cleanTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of tags) {
    const clean = tag.replace(/\s+/g, " ").trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    out.push(clean);
  }
  return out;
}

function rowIsEmpty(row: RecipeRow): boolean {
  return !text(row.step) && !text(row.ingredient) && row.amount === null && row.temp_c === null && row.minutes === null;
}

/**
 * The draft as it is saved: text trimmed (empty text becomes null), tags and photo ids each
 * once, blank recipe rows dropped, and no stage without a project.
 */
export function cleanSampleDraft(draft: SampleDraft): SampleDraft {
  return {
    ...draft,
    stage: draft.project_id === null ? null : text(draft.stage),
    photo_item_ids: [...new Set(draft.photo_item_ids)],
    fibre: text(draft.fibre),
    yarn_count: text(draft.yarn_count),
    dye: text(draft.dye),
    mordant: text(draft.mordant),
    wash_test: text(draft.wash_test),
    notes: draft.notes?.trim() ? draft.notes.trim() : null,
    tags: cleanTags(draft.tags),
    recipe: draft.recipe
      .filter((row) => !rowIsEmpty(row))
      .map((row) => ({ ...row, step: text(row.step) ?? "", ingredient: text(row.ingredient) })),
  };
}

/** The lightest and heaviest GSM a fabric sample can sensibly have: chiffon to heavy felt. */
export const GSM_RANGE = { min: 1, max: 2000 } as const;
/** Bath temperatures, °C: cold vats to pressure dyeing. */
export const TEMP_RANGE = { min: 0, max: 140 } as const;
/** The longest step, in minutes: 30 days, for a fermentation vat. */
export const MAX_MINUTES = 30 * 24 * 60;

export interface SampleIssue {
  /** The field to point at: "gsm", "stage", "recipe.2.unit". */
  field: string;
  message: string;
}

const isNumber = (value: number | null): value is number => value !== null && Number.isFinite(value);

/** What stops the draft from saving, in form order. [] when it can be saved. */
export function sampleIssues(draft: SampleDraft): SampleIssue[] {
  const issues: SampleIssue[] = [];
  if (!TECHNIQUES.includes(draft.technique as SampleTechnique)) {
    issues.push({ field: "technique", message: "Pick a technique." });
  }
  if (draft.gsm !== null) {
    if (!isNumber(draft.gsm) || draft.gsm < GSM_RANGE.min) {
      issues.push({ field: "gsm", message: "Enter the GSM as a number, 1 or more, like 110." });
    } else if (draft.gsm > GSM_RANGE.max) {
      issues.push({ field: "gsm", message: `Check the GSM. ${formatNumber(draft.gsm)} is heavier than any fabric; most weigh 30 to 600.` });
    }
  }
  if (text(draft.stage) && draft.project_id === null) {
    issues.push({ field: "stage", message: "Pick a project before you pick a stage." });
  }
  draft.recipe.forEach((row, i) => {
    if (rowIsEmpty(row)) return;
    const at = (key: string) => `recipe.${i}.${key}`;
    const n = i + 1;
    if (!text(row.step)) issues.push({ field: at("step"), message: `Name step ${n}, like Mordant or Dye bath.` });
    if (row.amount !== null) {
      if (!isNumber(row.amount) || row.amount < 0) {
        issues.push({ field: at("amount"), message: `Enter the amount in step ${n} as a number, 0 or more.` });
      } else if (row.unit === null) {
        issues.push({ field: at("unit"), message: `Add a unit for the amount in step ${n}, like % WOF or g.` });
      }
    }
    if (row.unit !== null && !RECIPE_UNITS.includes(row.unit)) {
      issues.push({ field: at("unit"), message: `Pick a unit for step ${n} from the list.` });
    }
    if (row.temp_c !== null && (!isNumber(row.temp_c) || row.temp_c < TEMP_RANGE.min || row.temp_c > TEMP_RANGE.max)) {
      issues.push({ field: at("temp_c"), message: `Check the temperature in step ${n}. Enter it in °C, from 0 to 140.` });
    }
    if (row.minutes !== null && (!isNumber(row.minutes) || row.minutes < 0 || row.minutes > MAX_MINUTES)) {
      issues.push({ field: at("minutes"), message: `Check the time in step ${n}. Enter it in minutes, up to 30 days.` });
    }
  });
  return issues;
}

/** What the Weave Draft Studio hands over: its draft's name and density, and where it lives. */
export interface WeaveSampleSource {
  name: string;
  epi: number | null;
  ppi: number | null;
  project_id: UUID | null;
  stage?: string | null;
}

/**
 * "Save to Sample Log" from the Weave Draft Studio (WeaveStudio.dc.html:95): a woven sample
 * with the draft's name and density in its notes, linked to the same project and stage.
 */
export function sampleFromWeave(source: WeaveSampleSource): SampleDraft {
  const density = [
    isNumber(source.epi) ? `${formatNumber(source.epi)} ends` : null,
    isNumber(source.ppi) ? `${formatNumber(source.ppi)} picks` : null,
  ].filter((part): part is string => part !== null);
  const name = source.name.trim() || "Untitled draft";
  const notes = density.length > 0 ? `From the weave draft "${name}": ${density.join(" and ")} per inch.` : `From the weave draft "${name}".`;
  return newSampleDraft({
    technique: "woven",
    project_id: source.project_id,
    stage: source.project_id === null ? null : (source.stage ?? null),
    notes,
  });
}
