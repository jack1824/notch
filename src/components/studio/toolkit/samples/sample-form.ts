import {
  cleanTags,
  newRecipeRow,
  newSampleDraft,
  RECIPE_UNITS,
  type RecipeRow,
  type RecipeUnit,
  type Sample,
  type SampleDraft,
  type SampleIssue,
  type SampleTechnique,
} from "@/lib/samples";
import type { UUID } from "@/lib/types";

// The "Log a sample" form's state (docs/SCREENS.md §17: a title, photos, technique, fibre, yarn
// count, GSM, dye, a recipe table, mordant, wash test and notes, tags, project and stage). The
// title is the student's own name for the sample (samples.title); left empty, the log names it
// from its technique and fibre. Numbers are
// kept as the student types them and read when the form is sent, so "1,5" or a stray letter
// is caught by the engine's checks (sampleIssues) with its own sentence, not silently dropped.
// The engine makes the draft (newSampleDraft, newRecipeRow, cleanTags); this file only turns
// it into fields and back.

/** What each field keeps: the store's limits (SAMPLE_LIMITS in src/lib/store/edits-toolkit.ts). */
export const FIELD_LIMITS = {
  title: 120,
  photos: 12,
  tags: 20,
  recipe: 30,
  fibre: 120,
  yarn_count: 40,
  dye: 120,
  mordant: 120,
  wash_test: 2000,
  notes: 2000,
  tag: 40,
  step: 60,
  ingredient: 80,
} as const;

export interface RecipeRowForm {
  /** Stable while the row is on screen, for React keys and focus. */
  key: string;
  step: string;
  ingredient: string;
  amount: string;
  unit: RecipeUnit | "";
  temp_c: string;
  minutes: string;
}

export interface SampleForm {
  title: string;
  project_id: UUID | null;
  stage: string | null;
  photo_item_ids: UUID[];
  technique: SampleTechnique;
  fibre: string;
  yarn_count: string;
  gsm: string;
  dye: string;
  mordant: string;
  recipe: RecipeRowForm[];
  wash_test: string;
  notes: string;
  tags: string[];
}

let rowKeys = 0;
const nextRowKey = () => `row-${++rowKeys}`;

const measureText = (value: number | null) => (value === null ? "" : String(value));

function rowForm(row: RecipeRow): RecipeRowForm {
  return {
    key: nextRowKey(),
    step: row.step,
    ingredient: row.ingredient ?? "",
    amount: measureText(row.amount),
    unit: row.unit ?? "",
    temp_c: measureText(row.temp_c),
    minutes: measureText(row.minutes),
  };
}

/** A saved sample (or a draft) as the form's fields. */
export function formOf(sample: Sample | SampleDraft): SampleForm {
  return {
    title: sample.title ?? "",
    project_id: sample.project_id,
    stage: sample.stage,
    photo_item_ids: [...sample.photo_item_ids],
    technique: sample.technique,
    fibre: sample.fibre ?? "",
    yarn_count: sample.yarn_count ?? "",
    gsm: measureText(sample.gsm),
    dye: sample.dye ?? "",
    mordant: sample.mordant ?? "",
    recipe: sample.recipe.map(rowForm),
    wash_test: sample.wash_test ?? "",
    notes: sample.notes ?? "",
    tags: [...sample.tags],
  };
}

/** A new sample's fields: the engine's blank draft, in the project and stage given. */
export function newForm(init: { project_id: UUID | null; stage: string | null; technique?: SampleTechnique }): SampleForm {
  return formOf(
    newSampleDraft({
      project_id: init.project_id,
      stage: init.project_id ? init.stage : null,
      technique: init.technique ?? "woven",
    }),
  );
}

/** A blank step for "Add a step". */
export function newRowForm(): RecipeRowForm {
  return rowForm(newRecipeRow());
}

/** "" is no value; "1,5" reads as 1.5; anything else that is not a number stays NaN for the checks to name. */
export function parseMeasure(text: string): number | null {
  const value = text.trim().replace(",", ".");
  if (value === "") return null;
  return /^-?\d*\.?\d+$/.test(value) ? Number(value) : Number.NaN;
}

const orNull = (text: string) => (text.trim() === "" ? null : text);

/** A step's fields as a recipe row. */
export function rowDraft(row: RecipeRowForm): RecipeRow {
  return {
    step: row.step,
    ingredient: orNull(row.ingredient),
    amount: parseMeasure(row.amount),
    unit: row.unit === "" ? null : row.unit,
    temp_c: parseMeasure(row.temp_c),
    minutes: parseMeasure(row.minutes),
  };
}

/** The fields as the draft the engine checks and the action saves. */
export function draftOf(form: SampleForm): SampleDraft {
  return {
    title: form.title.trim() === "" ? null : form.title.trim(),
    project_id: form.project_id,
    stage: form.project_id ? form.stage : null,
    photo_item_ids: [...form.photo_item_ids],
    technique: form.technique,
    fibre: orNull(form.fibre),
    yarn_count: orNull(form.yarn_count),
    gsm: parseMeasure(form.gsm),
    dye: orNull(form.dye),
    mordant: orNull(form.mordant),
    recipe: form.recipe.map(rowDraft),
    wash_test: orNull(form.wash_test),
    notes: orNull(form.notes),
    tags: [...form.tags],
  };
}

/** The engine's issues by field ("gsm", "recipe.2.unit"), the first message for each. */
export function issuesByField(issues: readonly SampleIssue[]): Record<string, string> {
  const byField: Record<string, string> = {};
  for (const issue of issues) byField[issue.field] ??= issue.message;
  return byField;
}

/**
 * Tags typed into the tag field ("Natural dye, resist"), added after the ones there: split on
 * commas, cleaned by the engine (each once, case ignored), at most FIELD_LIMITS.tags, each cut
 * to FIELD_LIMITS.tag characters.
 */
export function addTags(tags: readonly string[], input: string): string[] {
  const typed = input.split(",").map((tag) => tag.trim().slice(0, FIELD_LIMITS.tag));
  return cleanTags([...tags, ...typed]).slice(0, FIELD_LIMITS.tags);
}

export function isRecipeUnit(value: string): value is RecipeUnit {
  return (RECIPE_UNITS as readonly string[]).includes(value);
}
