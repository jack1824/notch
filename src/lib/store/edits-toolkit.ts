import { COLOR_COUNT } from "../colorway/quantize";
import type { Colorway } from "../colorway/types";
import { withoutInventions } from "../crafts/assistant";
import { craftChecks } from "../crafts/checks";
import { newCraftDoc } from "../crafts/edits";
import type { Artisan, CraftDoc, CraftMotif, CraftStep } from "../crafts/types";
import { cleanMeasured, isDateString, MAX_FIT_PHOTOS, nextFitNo, renumberFittings, validateFitting, type FittingInput } from "../fit/log";
import type { FitMeasured } from "../fit/types";
import { renumberQtyPerLook, sanitizeQtyPerLook } from "../materials/totals";
import type { Material } from "../materials/types";
import { validateMaterial, type MaterialInput } from "../materials/validate";
import type { CheckStatus, PreflightCheck } from "../preflight/types";
import { isPlaceholderPartner } from "../print/partners";
import { isPresetId, type PresetId } from "../print/presets";
import type { PrintExport, PrintSourceKind } from "../print/types";
import { sanitizeLooks } from "../range/looks";
import type { LookRenumbering } from "../range/types";
import { REPEAT_LAYOUTS } from "../repeat/layout";
import { validateRepeatSpec } from "../repeat/size";
import type { Repeat, RepeatLayout, RepeatSettings } from "../repeat/types";
import { cleanSampleDraft, sampleIssues } from "../samples/draft";
import type { Sample, SampleDraft } from "../samples/types";
import type { FittingRow, PaletteColor, Profile, Project, RangePlanRow, UUID } from "../types";
import { draftProblems } from "../weave/draft";
import type { Draft, WeaveDraft } from "../weave/types";
import { EditError, ownItem, ownProject, paragraph, short, touch, type EditContext } from "./edits";
import type { Tables } from "./tables";

// The toolkit's edits (docs/BRANCH_AI_PLAN.md §4–6; docs/SCREENS.md §15–26): repeats,
// colorways, weave drafts, samples, craft studies, range plans, materials, fittings and print
// exports. Pure functions like ./edits.ts: each edits the tables in place, checks that every
// row, project and item it touches is the student's own, keeps the engines' rules (their
// checks give the error sentences) and throws an EditError the screen can show. A tool's
// server action runs one of them inside editAsStudent (src/lib/store/student.ts).
//
// Each create takes the project the row belongs to, so the row and its project share an
// owner; updates never move a row to another project or student. Rows other students made
// are "not in your Studio", the same as rows that do not exist.

// ---------------------------------------------------------------------------------------
// Shared checks
// ---------------------------------------------------------------------------------------

const HEX = /^#[0-9A-F]{6}$/i;

/** The student's own item id, or null for null; another student's item or an unknown id is an EditError. */
function ownItemOrNull(t: Tables, owner: Profile, itemId: UUID | null | undefined): UUID | null {
  if (itemId === null || itemId === undefined) return null;
  return ownItem(t, owner, itemId).id;
}

/** Item ids as stored: each once, every one the student's own. */
function ownItemIds(t: Tables, owner: Profile, ids: readonly UUID[], max: number): UUID[] {
  if (!Array.isArray(ids)) throw new EditError("Add the photos again.");
  const unique = [...new Set(ids)];
  if (unique.length > max) throw new EditError(`Add up to ${max} photos.`);
  return unique.map((id) => ownItem(t, owner, id).id);
}

/**
 * Photo slots that keep their places (a fitting's front, side and back): each slot is one of
 * the student's own items or null, at most `max` slots, trailing empty slots dropped.
 */
function ownPhotoSlots(t: Tables, owner: Profile, ids: readonly (UUID | null)[], max: number): (UUID | null)[] {
  if (!Array.isArray(ids)) throw new EditError("Add the photos again.");
  if (ids.length > max) throw new EditError(`Add up to ${max} photos.`);
  const slots = ids.map((id) => (id === null ? null : ownItem(t, owner, id).id));
  const used = slots.filter((id): id is UUID => id !== null);
  if (new Set(used).size !== used.length) throw new EditError("Each photo goes in one place.");
  while (slots.length > 0 && slots[slots.length - 1] === null) slots.pop();
  return slots;
}

/** A row of a toolkit table that belongs to the student, or an EditError naming what it is. */
function ownRow<T extends { id: UUID; owner_id: UUID }>(rows: T[], owner: Profile, id: UUID, what: string): T {
  const row = rows.find((candidate) => candidate.id === id && candidate.owner_id === owner.id);
  if (!row) throw new EditError(`That ${what} is not in your Studio.`);
  return row;
}

function removeRow<T>(rows: T[], row: T): void {
  rows.splice(rows.indexOf(row), 1);
}

function projectOfRow(t: Tables, owner: Profile, projectId: UUID | null): Project | null {
  return projectId === null ? null : (t.projects.find((project) => project.id === projectId && project.owner_id === owner.id) ?? null);
}

/** A finite number within [min, max], or an EditError with `message`. */
function within(value: unknown, min: number, max: number, message: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new EditError(message);
  return value;
}

/** A named color as stored: a name on one line and a capital hex. */
function cleanColor(color: PaletteColor | null | undefined): PaletteColor {
  const name = typeof color?.name === "string" ? short(color.name, 40) : null;
  if (!color || !name || typeof color.hex !== "string" || !HEX.test(color.hex)) {
    throw new EditError("Give every color a name and a hex code like #8E3328.");
  }
  return { name, hex: color.hex.toUpperCase() };
}

const CHECK_STATUSES: readonly CheckStatus[] = ["pass", "info", "warning", "error"];

/** Print check results as the engine returned them (src/lib/preflight); anything else is refused. */
function cleanPreflight(checks: readonly PreflightCheck[]): PreflightCheck[] {
  if (!Array.isArray(checks) || checks.length > 40) throw new EditError("That print check could not be saved. Run it again.");
  for (const check of checks) {
    const ok =
      typeof check === "object" &&
      check !== null &&
      typeof check.id === "string" &&
      CHECK_STATUSES.includes(check.status) &&
      typeof check.title === "string" &&
      typeof check.message === "string" &&
      typeof check.detail === "object" &&
      check.detail !== null;
    if (!ok) throw new EditError("That print check could not be saved. Run it again.");
  }
  return structuredClone([...checks]);
}

// ---------------------------------------------------------------------------------------
// Repeats (Repeat Maker, §4.1)
// ---------------------------------------------------------------------------------------

/** The largest tile side the Repeat Maker saves, in cm: past any fabric width or engineered panel. */
export const MAX_TILE_CM = 500;
/** The highest export resolution it saves. */
export const MAX_DPI = 1200;

export interface RepeatInput {
  project_id: UUID;
  /** The motif: one of the student's pictures. */
  motif_item_id: UUID;
  layout: RepeatLayout;
  /** Custom step and drop, 0 to 100% (one of them 0); default 0. */
  offset_x_pct?: number;
  offset_y_pct?: number;
  tile_w_cm: number;
  tile_h_cm: number;
  /** Default 300. */
  dpi?: number;
  settings: RepeatSettings;
  /** The exported repeat, once saved as an item. */
  output_item_id?: UUID | null;
  /** The last print check (src/lib/preflight). */
  preflight?: PreflightCheck[] | null;
}

/** What "Save" changes on a repeat: anything but its project. */
export type RepeatPatch = Partial<Omit<RepeatInput, "project_id">>;

function cleanRepeatSettings(settings: RepeatSettings): RepeatSettings {
  if (typeof settings !== "object" || settings === null) throw new EditError("Set the motif's scale, rotation, spacing and background.");
  const clean: RepeatSettings = {
    scale: within(settings.scale, 10, 400, "Set the motif scale from 10 to 400%."),
    rotation: within(settings.rotation, -360, 360, "Set the rotation from -360 to 360 degrees."),
    spacing: within(settings.spacing, 0, 100, "Set the spacing from 0 to 100%."),
    background: typeof settings.background === "string" && HEX.test(settings.background) ? settings.background.toUpperCase() : "",
  };
  if (!clean.background) throw new EditError("Choose a background color.");
  if (settings.fabric_width_cm !== undefined) {
    clean.fabric_width_cm = within(settings.fabric_width_cm, 10, 400, "Enter a fabric width from 10 to 400 cm.");
  }
  return clean;
}

/** The repeat's numbers checked with the engine's own messages (validateRepeatSpec), whatever device saves it. */
function checkRepeatSize(repeat: Pick<Repeat, "layout" | "offset_x_pct" | "offset_y_pct" | "tile_w_cm" | "tile_h_cm" | "dpi">): void {
  if (!REPEAT_LAYOUTS.some((option) => option.id === repeat.layout)) throw new EditError("Choose a layout for the repeat.");
  const problems = validateRepeatSpec({
    layout: repeat.layout,
    offsetXPct: repeat.offset_x_pct,
    offsetYPct: repeat.offset_y_pct,
    tileWidthCm: repeat.tile_w_cm,
    tileHeightCm: repeat.tile_h_cm,
    dpi: repeat.dpi,
    // The canvas limit is the exporting browser's, not the store's.
    canvas: { maxSide: Number.POSITIVE_INFINITY, maxArea: Number.POSITIVE_INFINITY },
  });
  if (problems.length > 0) throw new EditError(problems[0]);
  if (repeat.tile_w_cm > MAX_TILE_CM || repeat.tile_h_cm > MAX_TILE_CM) throw new EditError(`Keep the tile to ${MAX_TILE_CM} cm or less.`);
  if (repeat.dpi > MAX_DPI) throw new EditError(`Use a DPI of ${MAX_DPI} or less.`);
  for (const offset of [repeat.offset_x_pct, repeat.offset_y_pct]) within(offset, 0, 100, "Enter a drop and a step from 0 to 100%.");
}

function motifOf(t: Tables, owner: Profile, itemId: UUID): UUID {
  const item = ownItem(t, owner, itemId);
  if (item.kind !== "image") throw new EditError("Choose a picture for the motif.");
  return item.id;
}

/** "Save" in the Repeat Maker the first time: a new repeat on the student's project. */
export function createRepeat(t: Tables, owner: Profile, input: RepeatInput, ctx: EditContext): Repeat {
  const project = ownProject(t, owner, input.project_id);
  const repeat: Repeat = {
    id: ctx.newId(),
    owner_id: owner.id,
    project_id: project.id,
    motif_item_id: motifOf(t, owner, input.motif_item_id),
    layout: input.layout,
    offset_x_pct: input.offset_x_pct ?? 0,
    offset_y_pct: input.offset_y_pct ?? 0,
    tile_w_cm: input.tile_w_cm,
    tile_h_cm: input.tile_h_cm,
    dpi: input.dpi ?? 300,
    settings: cleanRepeatSettings(input.settings),
    output_item_id: ownItemOrNull(t, owner, input.output_item_id),
    preflight: input.preflight ? cleanPreflight(input.preflight) : null,
    created_at: ctx.now,
  };
  checkRepeatSize(repeat);
  t.repeats.push(repeat);
  touch(project, ctx);
  return repeat;
}

/** Saves changes to a repeat: its settings, its motif, the exported file or the last print check. */
export function updateRepeat(t: Tables, owner: Profile, repeatId: UUID, patch: RepeatPatch, ctx: EditContext): Repeat {
  const repeat = ownRow(t.repeats, owner, repeatId, "repeat");
  const next: Repeat = { ...repeat };
  if (patch.motif_item_id !== undefined) next.motif_item_id = motifOf(t, owner, patch.motif_item_id);
  if (patch.layout !== undefined) next.layout = patch.layout;
  if (patch.offset_x_pct !== undefined) next.offset_x_pct = patch.offset_x_pct;
  if (patch.offset_y_pct !== undefined) next.offset_y_pct = patch.offset_y_pct;
  if (patch.tile_w_cm !== undefined) next.tile_w_cm = patch.tile_w_cm;
  if (patch.tile_h_cm !== undefined) next.tile_h_cm = patch.tile_h_cm;
  if (patch.dpi !== undefined) next.dpi = patch.dpi;
  if (patch.settings !== undefined) next.settings = cleanRepeatSettings(patch.settings);
  if (patch.output_item_id !== undefined) next.output_item_id = ownItemOrNull(t, owner, patch.output_item_id);
  if (patch.preflight !== undefined) next.preflight = patch.preflight === null ? null : cleanPreflight(patch.preflight);
  checkRepeatSize(next);
  Object.assign(repeat, next);
  const project = projectOfRow(t, owner, repeat.project_id);
  if (project) touch(project, ctx);
  return repeat;
}

/** Deletes a repeat. Colorways made from it keep their print and lose only the link to it. */
export function deleteRepeat(t: Tables, owner: Profile, repeatId: UUID, ctx: EditContext): Repeat {
  const repeat = ownRow(t.repeats, owner, repeatId, "repeat");
  for (const colorway of t.colorways) if (colorway.repeat_id === repeat.id) colorway.repeat_id = null;
  removeRow(t.repeats, repeat);
  const project = projectOfRow(t, owner, repeat.project_id);
  if (project) touch(project, ctx);
  return repeat;
}

// ---------------------------------------------------------------------------------------
// Colorways (Colorway Studio, §4.2)
// ---------------------------------------------------------------------------------------

export interface ColorwayInput {
  project_id: UUID;
  /** The print it recolors: one of the student's pictures. */
  source_item_id: UUID;
  /** The repeat the print came from, when it did. */
  repeat_id?: UUID | null;
  /** The target of each source color, in the source colors' order (src/lib/colorway); 1 to 16. */
  palette: PaletteColor[];
  output_item_id?: UUID | null;
  /** The student's name for it ("Rust and indigo"), up to MAX_COLORWAY_NAME characters; empty is none. */
  name?: string | null;
}

/** The longest name a colorway keeps. */
export const MAX_COLORWAY_NAME = 80;

export type ColorwayPatch = Partial<Pick<ColorwayInput, "palette" | "output_item_id" | "name">>;

/** A colorway's palette as stored. Unlike a picture's palette, a color may repeat (two parts mapped alike). */
function cleanColorwayPalette(palette: readonly PaletteColor[]): PaletteColor[] {
  if (!Array.isArray(palette) || palette.length === 0) throw new EditError("Choose the colors for this colorway.");
  if (palette.length > COLOR_COUNT.max) throw new EditError(`A colorway has ${COLOR_COUNT.max} colors at most.`);
  return palette.map(cleanColor);
}

/** "Save to project" in Colorway Studio. */
export function createColorway(t: Tables, owner: Profile, input: ColorwayInput, ctx: EditContext): Colorway {
  const project = ownProject(t, owner, input.project_id);
  const source = ownItem(t, owner, input.source_item_id);
  if (source.kind !== "image") throw new EditError("Choose a picture of the print to recolor.");
  const repeatId = input.repeat_id ? ownRow(t.repeats, owner, input.repeat_id, "repeat").id : null;
  const colorway: Colorway = {
    id: ctx.newId(),
    owner_id: owner.id,
    project_id: project.id,
    source_item_id: source.id,
    repeat_id: repeatId,
    palette: cleanColorwayPalette(input.palette),
    output_item_id: ownItemOrNull(t, owner, input.output_item_id),
    name: short(input.name, MAX_COLORWAY_NAME),
    created_at: ctx.now,
  };
  t.colorways.push(colorway);
  touch(project, ctx);
  return colorway;
}

/** Saves a colorway's new colors, or the file it was exported to. */
export function updateColorway(t: Tables, owner: Profile, colorwayId: UUID, patch: ColorwayPatch, ctx: EditContext): Colorway {
  const colorway = ownRow(t.colorways, owner, colorwayId, "colorway");
  const palette = patch.palette !== undefined ? cleanColorwayPalette(patch.palette) : colorway.palette;
  const output = patch.output_item_id !== undefined ? ownItemOrNull(t, owner, patch.output_item_id) : colorway.output_item_id;
  colorway.palette = palette;
  colorway.output_item_id = output;
  if (patch.name !== undefined) colorway.name = short(patch.name, MAX_COLORWAY_NAME);
  const project = projectOfRow(t, owner, colorway.project_id);
  if (project) touch(project, ctx);
  return colorway;
}

export function deleteColorway(t: Tables, owner: Profile, colorwayId: UUID, ctx: EditContext): Colorway {
  const colorway = ownRow(t.colorways, owner, colorwayId, "colorway");
  removeRow(t.colorways, colorway);
  const project = projectOfRow(t, owner, colorway.project_id);
  if (project) touch(project, ctx);
  return colorway;
}

// ---------------------------------------------------------------------------------------
// Weave drafts (Weave Draft Studio, §4.3)
// ---------------------------------------------------------------------------------------

export const UNTITLED_DRAFT = "Untitled draft";
const MAX_DRAFT_NAME = 80;

export interface WeaveDraftInput extends Draft {
  project_id: UUID;
  /** Empty saves as "Untitled draft". */
  name: string;
}

export type WeaveDraftPatch = Partial<Draft & { name: string }>;

/** Only the draft's own fields, checked with the engine's messages (draftProblems). */
function cleanDraft(draft: Draft): Draft {
  const runs = (value: Draft["warp_colors"]) =>
    value.map((run) => ({ hex: typeof run.hex === "string" ? run.hex.toUpperCase() : run.hex, count: run.count }));
  let clean: Draft;
  let problems: string[];
  try {
    clean = {
      shafts: draft.shafts,
      treadles: draft.treadles,
      threading: [...draft.threading],
      tieup: draft.tieup.map((lifts) => [...lifts]),
      treadling: [...draft.treadling],
      warp_colors: runs(draft.warp_colors),
      weft_colors: runs(draft.weft_colors),
      epi: draft.epi,
      ppi: draft.ppi,
    };
    problems = draftProblems(clean);
  } catch {
    throw new EditError("That draft could not be read. Start again from a weave in the library.");
  }
  if (problems.length > 0) throw new EditError(problems[0]);
  return clean;
}

const draftName = (name: string | undefined) => short(name, MAX_DRAFT_NAME) ?? UNTITLED_DRAFT;

/** "Save draft" the first time. */
export function createWeaveDraft(t: Tables, owner: Profile, input: WeaveDraftInput, ctx: EditContext): WeaveDraft {
  const project = ownProject(t, owner, input.project_id);
  const draft: WeaveDraft = {
    ...cleanDraft(input),
    id: ctx.newId(),
    owner_id: owner.id,
    project_id: project.id,
    name: draftName(input.name),
    created_at: ctx.now,
    updated_at: ctx.now,
  };
  t.weave_drafts.push(draft);
  touch(project, ctx);
  return draft;
}

/** "Save draft" again: the grids, colors, densities or name. */
export function updateWeaveDraft(t: Tables, owner: Profile, draftId: UUID, patch: WeaveDraftPatch, ctx: EditContext): WeaveDraft {
  const draft = ownRow(t.weave_drafts, owner, draftId, "weave draft");
  const { name, ...fields } = patch;
  const merged = cleanDraft({ ...draft, ...fields });
  Object.assign(draft, merged, { name: name === undefined ? draft.name : draftName(name), updated_at: ctx.now });
  const project = projectOfRow(t, owner, draft.project_id);
  if (project) touch(project, ctx);
  return draft;
}

export function deleteWeaveDraft(t: Tables, owner: Profile, draftId: UUID, ctx: EditContext): WeaveDraft {
  const draft = ownRow(t.weave_drafts, owner, draftId, "weave draft");
  removeRow(t.weave_drafts, draft);
  const project = projectOfRow(t, owner, draft.project_id);
  if (project) touch(project, ctx);
  return draft;
}

// ---------------------------------------------------------------------------------------
// Samples (Sample Log, §4.4)
// ---------------------------------------------------------------------------------------

/** Ours: what one sample keeps. */
export const SAMPLE_LIMITS = { photos: 12, tags: 20, recipe: 30, short: 120, long: 2000 } as const;

/** The form's draft as saved: the engine's clean-up and checks (src/lib/samples), and the student's own project, stage and photos. */
function checkedSample(t: Tables, owner: Profile, draft: SampleDraft): SampleDraft {
  // The form's checks on what was sent (a stage without a project is said, not dropped), then the clean-up.
  const issues = sampleIssues(draft);
  if (issues.length > 0) throw new EditError(issues[0].message);
  const clean = cleanSampleDraft(draft);
  if (clean.project_id !== null) {
    const project = ownProject(t, owner, clean.project_id);
    if (clean.stage !== null && !t.project_stages.some((stage) => stage.project_id === project.id && stage.stage === clean.stage)) {
      throw new EditError("That stage is not in this project.");
    }
  }
  if (clean.tags.length > SAMPLE_LIMITS.tags) throw new EditError(`A sample keeps ${SAMPLE_LIMITS.tags} tags at most.`);
  if (clean.recipe.length > SAMPLE_LIMITS.recipe) throw new EditError(`A recipe keeps ${SAMPLE_LIMITS.recipe} steps at most.`);
  const { title, ...rest } = clean;
  return {
    ...rest,
    // Left out: the sample keeps the title it has. Empty clears it.
    ...(title !== undefined ? { title: short(title, MAX_SAMPLE_TITLE) } : {}),
    photo_item_ids: ownItemIds(t, owner, clean.photo_item_ids, SAMPLE_LIMITS.photos),
    fibre: short(clean.fibre, SAMPLE_LIMITS.short),
    yarn_count: short(clean.yarn_count, 40),
    dye: short(clean.dye, SAMPLE_LIMITS.short),
    mordant: short(clean.mordant, SAMPLE_LIMITS.short),
    wash_test: paragraph(clean.wash_test, SAMPLE_LIMITS.long),
    notes: paragraph(clean.notes, SAMPLE_LIMITS.long),
    tags: clean.tags.map((tag) => tag.slice(0, 40).trim()),
    recipe: clean.recipe.map((row) => ({ ...row, step: row.step.slice(0, 60), ingredient: short(row.ingredient, 80) })),
  };
}

/** The longest title a sample keeps. */
export const MAX_SAMPLE_TITLE = 120;

/** "Log a sample". */
export function createSample(t: Tables, owner: Profile, draft: SampleDraft, ctx: EditContext): Sample {
  const sample: Sample = { title: null, ...checkedSample(t, owner, draft), id: ctx.newId(), owner_id: owner.id, created_at: ctx.now };
  t.samples.push(sample);
  const project = projectOfRow(t, owner, sample.project_id);
  if (project) touch(project, ctx);
  return sample;
}

/** Saves the sample's form again, whole. */
export function updateSample(t: Tables, owner: Profile, sampleId: UUID, draft: SampleDraft, ctx: EditContext): Sample {
  const sample = ownRow(t.samples, owner, sampleId, "sample");
  Object.assign(sample, checkedSample(t, owner, draft));
  const project = projectOfRow(t, owner, sample.project_id);
  if (project) touch(project, ctx);
  return sample;
}

export function deleteSample(t: Tables, owner: Profile, sampleId: UUID): Sample {
  const sample = ownRow(t.samples, owner, sampleId, "sample");
  removeRow(t.samples, sample);
  return sample;
}

// ---------------------------------------------------------------------------------------
// Craft studies (Craft Cluster Documenter, §4.5)
// ---------------------------------------------------------------------------------------

/** Ours: what one craft study keeps. */
export const CRAFT_LIMITS = { line: 120, text: 4000, artisans: 40, steps: 60, motifs: 60, photos: 12 } as const;

export interface NewCraftDocInput {
  project_id: UUID;
  craft?: string;
  region?: string;
  cluster?: string;
  visited_on?: string | null;
}

export type CraftDocPatch = Partial<
  Pick<CraftDoc, "craft" | "region" | "cluster" | "visited_on" | "artisans" | "tools" | "steps" | "motifs" | "interventions">
>;

// Text is kept as the student wrote it, placeholders and all: square brackets mark what is
// still to write (src/lib/crafts/placeholders.ts), and only the student fills them in. Ends
// are trimmed, line breaks kept. Text over its limit is refused rather than cut, so a cut can
// never split a placeholder or drop the end of what the artisans said.
const LIMIT_TEXT = new Intl.NumberFormat("en-IN");

function notOver(value: string, max: number, what: string): string {
  if (value.length > max) throw new EditError(`Shorten ${what} to ${LIMIT_TEXT.format(max)} characters or fewer.`);
  return value;
}

const line = (value: unknown, what: string) =>
  typeof value === "string" ? notOver(value.replace(/\s+/g, " ").trim(), CRAFT_LIMITS.line, what) : "";
const text = (value: unknown, what: string) =>
  typeof value === "string" ? notOver(value.replace(/\r\n?/g, "\n").trim(), CRAFT_LIMITS.text, what) : "";

function cleanVisit(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (!isDateString(value)) throw new EditError("Enter the date of your visit, or leave it empty.");
  return value;
}

function cleanArtisans(artisans: readonly Artisan[]): Artisan[] {
  if (!Array.isArray(artisans)) throw new EditError("Add the artisans again.");
  if (artisans.length > CRAFT_LIMITS.artisans) throw new EditError(`A craft study keeps ${CRAFT_LIMITS.artisans} artisans at most.`);
  return artisans.map((artisan) => {
    if (typeof artisan !== "object" || artisan === null || typeof artisan.consent !== "boolean") {
      throw new EditError("Record each artisan's consent as given or not yet.");
    }
    return {
      name: line(artisan.name, "an artisan's name"),
      role: line(artisan.role, "an artisan's role"),
      consent: artisan.consent,
      credit_as: line(artisan.credit_as, "an artisan's credit"),
    };
  });
}

function cleanSteps(t: Tables, owner: Profile, steps: readonly CraftStep[]): CraftStep[] {
  if (!Array.isArray(steps)) throw new EditError("Add the steps again.");
  if (steps.length > CRAFT_LIMITS.steps) throw new EditError(`A craft study keeps ${CRAFT_LIMITS.steps} steps at most.`);
  return steps.map((step) => ({
    title: line(step?.title, "a step's title"),
    notes: text(step?.notes, "a step's notes"),
    photo_item_ids: ownItemIds(t, owner, step?.photo_item_ids ?? [], CRAFT_LIMITS.photos),
  }));
}

function cleanMotifs(t: Tables, owner: Profile, motifs: readonly CraftMotif[]): CraftMotif[] {
  if (!Array.isArray(motifs)) throw new EditError("Add the motifs again.");
  if (motifs.length > CRAFT_LIMITS.motifs) throw new EditError(`A craft study keeps ${CRAFT_LIMITS.motifs} motifs at most.`);
  return motifs.map((motif) => ({
    item_id: ownItemOrNull(t, owner, motif?.item_id),
    name: line(motif?.name, "a motif's name"),
    meaning_as_told: text(motif?.meaning_as_told, "a motif's meaning"),
  }));
}

/** A new, empty craft study on the student's project (newCraftDoc): no artisans, nothing invented. */
export function createCraftDoc(t: Tables, owner: Profile, input: NewCraftDocInput, ctx: EditContext): CraftDoc {
  const project = ownProject(t, owner, input.project_id);
  const doc = newCraftDoc({ id: ctx.newId(), owner_id: owner.id, project_id: project.id, created_at: ctx.now });
  doc.craft = line(input.craft, "the craft's name");
  doc.region = line(input.region, "the region");
  doc.cluster = line(input.cluster, "the cluster");
  doc.visited_on = cleanVisit(input.visited_on);
  t.craft_docs.push(doc);
  touch(project, ctx);
  return doc;
}

/**
 * After the Assistant's guard (withoutInventions): a field the guard emptied, because all the
 * Assistant wrote there was its own, goes back to the student's version, so the student's
 * text and placeholders ("[Notes: which blocks]") are never lost to an invention. Fields are
 * matched by place (step i, motif i); a step the Assistant added has no version to go back to
 * and stays empty, which shows its placeholder.
 */
function keepStudentText(before: CraftDoc, after: CraftDoc, guarded: CraftDoc): CraftDoc {
  const back = (was: string | undefined, wrote: string, kept: string) => (kept === "" && wrote !== "" && was ? was : kept);
  return {
    ...guarded,
    tools: back(before.tools, after.tools, guarded.tools),
    interventions: back(before.interventions, after.interventions, guarded.interventions),
    steps: guarded.steps.map((step, i) => ({
      ...step,
      title: back(before.steps[i]?.title, after.steps[i]?.title ?? "", step.title),
      notes: back(before.steps[i]?.notes, after.steps[i]?.notes ?? "", step.notes),
    })),
    motifs: guarded.motifs.map((motif, i) => ({
      ...motif,
      name: back(before.motifs[i]?.name, after.motifs[i]?.name ?? "", motif.name),
      meaning_as_told: back(before.motifs[i]?.meaning_as_told, after.motifs[i]?.meaning_as_told ?? "", motif.meaning_as_told),
    })),
  };
}

export interface CraftDocEditOptions {
  /**
   * The change came from the Assistant: withoutInventions (src/lib/crafts/assistant.ts) takes
   * out everything it may not write (motif meanings, process details, artisans and consent)
   * before it is saved. A student's own edit leaves this off.
   */
  assistant?: boolean;
}

/**
 * "Add to my portfolio page": the study shows as a chapter of its project's public page (only
 * consenting artisans, as publicCraftDoc shows them). Adding is refused while the study has
 * something to fix (craftChecks), with the first thing to fix; taking it off always works.
 */
export function setCraftDocInPortfolio(t: Tables, owner: Profile, docId: UUID, added: boolean, ctx: EditContext): CraftDoc {
  const doc = ownRow(t.craft_docs, owner, docId, "craft study");
  if (added) {
    const errors = craftChecks(doc).filter((check) => check.level === "error");
    if (errors.length > 0) throw new EditError(errors[0].message);
  }
  doc.added_to_portfolio = added;
  const project = projectOfRow(t, owner, doc.project_id);
  if (project) touch(project, ctx);
  return doc;
}

/** Saves the fields the form changed. Consent is the student's to record; the Assistant can never change it. */
export function updateCraftDoc(
  t: Tables,
  owner: Profile,
  docId: UUID,
  patch: CraftDocPatch,
  ctx: EditContext,
  options: CraftDocEditOptions = {},
): CraftDoc {
  const doc = ownRow(t.craft_docs, owner, docId, "craft study");
  let next: CraftDoc = { ...doc };
  if (patch.craft !== undefined) next.craft = line(patch.craft, "the craft's name");
  if (patch.region !== undefined) next.region = line(patch.region, "the region");
  if (patch.cluster !== undefined) next.cluster = line(patch.cluster, "the cluster");
  if (patch.visited_on !== undefined) next.visited_on = cleanVisit(patch.visited_on);
  if (patch.artisans !== undefined) next.artisans = cleanArtisans(patch.artisans);
  if (patch.tools !== undefined) next.tools = text(patch.tools, "the tools and materials");
  if (patch.steps !== undefined) next.steps = cleanSteps(t, owner, patch.steps);
  if (patch.motifs !== undefined) next.motifs = cleanMotifs(t, owner, patch.motifs);
  if (patch.interventions !== undefined) next.interventions = text(patch.interventions, "the design interventions");
  if (options.assistant) next = keepStudentText(doc, next, withoutInventions(doc, next));
  Object.assign(doc, next);
  const project = projectOfRow(t, owner, doc.project_id);
  if (project) touch(project, ctx);
  return doc;
}

/** Records, or takes back, one artisan's consent to be shown publicly. Only the student does this. */
export function setArtisanConsent(t: Tables, owner: Profile, docId: UUID, index: number, consent: boolean, ctx: EditContext): CraftDoc {
  const doc = ownRow(t.craft_docs, owner, docId, "craft study");
  if (!Number.isInteger(index) || index < 0 || index >= doc.artisans.length) throw new EditError("That artisan is not in this study.");
  doc.artisans = doc.artisans.map((artisan, i) => (i === index ? { ...artisan, consent } : artisan));
  const project = projectOfRow(t, owner, doc.project_id);
  if (project) touch(project, ctx);
  return doc;
}

export function deleteCraftDoc(t: Tables, owner: Profile, docId: UUID, ctx: EditContext): CraftDoc {
  const doc = ownRow(t.craft_docs, owner, docId, "craft study");
  removeRow(t.craft_docs, doc);
  const project = projectOfRow(t, owner, doc.project_id);
  if (project) touch(project, ctx);
  return doc;
}

// ---------------------------------------------------------------------------------------
// Range plans (Range Planner, §5.3): one per project
// ---------------------------------------------------------------------------------------

export interface RangePlanSaveOptions {
  /**
   * How look numbers changed (removeLook, moveLook in src/lib/range): the project's materials
   * and fittings follow their looks.
   */
  renumbering?: LookRenumbering;
  /**
   * A removed look's fittings are the student's record: without this the save is refused
   * while any exist (the screen asks first), with it they are deleted with the look.
   */
  removeFittings?: boolean;
}

export interface RangePlanSave {
  plan: RangePlanRow;
  /** Fittings deleted with their look. */
  removedFittings: FittingRow[];
  /** Quantities dropped from materials with their look. */
  droppedQuantities: { material_id: UUID; look_no: number; qty: number }[];
}

const RENUMBERING_LOST = "The looks moved in a way Notch could not follow. Reload and try again.";

/**
 * The renumbering the save applies: the screen's (removeLook, moveLook), plus every look the
 * old plan had past the new count that it does not mention, as removed from the end. So a
 * plan saved shorter without a renumbering still asks before its fittings go, and drops (and
 * reports) the quantities of the looks that went. A renumbering that moves a look past the
 * new count, or names a look twice, is refused.
 */
function effectiveRenumbering(renumbering: LookRenumbering | undefined, oldCount: number, newCount: number): LookRenumbering {
  if (renumbering !== undefined && !Array.isArray(renumbering)) throw new EditError(RENUMBERING_LOST);
  const entries = (renumbering ?? []).map((entry) => {
    const valid =
      Number.isInteger(entry?.from) &&
      entry.from >= 1 &&
      (entry.to === null || (Number.isInteger(entry.to) && entry.to >= 1 && entry.to <= newCount));
    if (!valid) throw new EditError(RENUMBERING_LOST);
    return { from: entry.from, to: entry.to };
  });
  const named = new Set(entries.map((entry) => entry.from));
  if (named.size !== entries.length) throw new EditError(RENUMBERING_LOST);
  for (let look = newCount + 1; look <= oldCount; look++) if (!named.has(look)) entries.push({ from: look, to: null });
  return entries;
}

/**
 * Saves the project's range plan as the grid holds it (creating it the first time). Looks go
 * through sanitizeLooks; sketches must be the student's items and fabrics the project's
 * materials, or the cell keeps its text without the link. The project's materials and
 * fittings follow their looks: by the renumbering the screen passes (removeLook, moveLook),
 * and a plan saved with fewer looks than it had loses its last looks (effectiveRenumbering),
 * so a removed look's fittings are never left behind on a look that is gone.
 */
export function saveRangePlan(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  looks: unknown,
  ctx: EditContext,
  options: RangePlanSaveOptions = {},
): RangePlanSave {
  const project = ownProject(t, owner, projectId);
  const clean = sanitizeLooks(looks);
  const existing = t.range_plans.find((plan) => plan.project_id === project.id);
  const renumbering = effectiveRenumbering(options.renumbering, existing?.looks.length ?? 0, clean.length);
  const materialIds = new Set(t.materials.filter((material) => material.project_id === project.id).map((material) => material.id));
  for (const look of clean) {
    for (const cell of Object.values(look.cells)) {
      if (!cell) continue;
      if (cell.sketch_item_id && !t.items.some((item) => item.id === cell.sketch_item_id && item.owner_id === owner.id)) {
        cell.sketch_item_id = null;
      }
      if (cell.material_id && !materialIds.has(cell.material_id)) cell.material_id = null;
    }
  }

  const removedFittings: FittingRow[] = [];
  const droppedQuantities: RangePlanSave["droppedQuantities"] = [];
  if (renumbering.length > 0) {
    const own = t.fittings.filter((fitting) => fitting.project_id === project.id);
    const { fittings: kept, orphaned } = renumberFittings(own, renumbering);
    if (orphaned.length > 0 && !options.removeFittings) {
      const looksWith = [...new Set(orphaned.map((fitting) => fitting.look_no))].sort((a, b) => a - b);
      const which = looksWith.length === 1 ? `Look ${looksWith[0]} has` : `Looks ${looksWith.join(", ")} have`;
      throw new EditError(`${which} fittings logged. Delete them with the look, or keep the look.`);
    }
    for (const fitting of kept) {
      const row = t.fittings.find((candidate) => candidate.id === fitting.id);
      if (row) row.look_no = fitting.look_no;
    }
    for (const fitting of orphaned) {
      const row = t.fittings.find((candidate) => candidate.id === fitting.id);
      if (row) {
        removeRow(t.fittings, row);
        removedFittings.push(row);
      }
    }
    for (const material of t.materials) {
      if (material.project_id !== project.id) continue;
      const { material: moved, dropped } = renumberQtyPerLook(material, renumbering);
      material.qty_per_look = moved.qty_per_look;
      for (const { look_no, qty } of dropped) droppedQuantities.push({ material_id: material.id, look_no, qty });
    }
  }

  const plan: RangePlanRow = { project_id: project.id, owner_id: owner.id, looks: clean, updated_at: ctx.now };
  if (existing) t.range_plans[t.range_plans.indexOf(existing)] = plan;
  else t.range_plans.push(plan);
  touch(project, ctx);
  return { plan, removedFittings, droppedQuantities };
}

// ---------------------------------------------------------------------------------------
// Materials (Fabric and Trims Tracker, §5.5)
// ---------------------------------------------------------------------------------------

/** The form's row checked with the engine's messages (validateMaterial) and cleaned. */
function checkedMaterial(t: Tables, owner: Profile, input: MaterialInput): MaterialInput {
  const problems = validateMaterial(input);
  if (problems.length > 0) throw new EditError(problems[0].message);
  return {
    kind: input.kind,
    name: input.name.trim().replace(/\s+/g, " "),
    swatch_item_id: ownItemOrNull(t, owner, input.swatch_item_id),
    supplier: short(input.supplier, 120),
    city: short(input.city, 80),
    unit_price: input.unit_price === null ? null : Math.round(input.unit_price * 100) / 100,
    unit: input.unit,
    qty_per_look: sanitizeQtyPerLook(input.qty_per_look),
    notes: paragraph(input.notes, 500),
  };
}

export function createMaterial(t: Tables, owner: Profile, projectId: UUID, input: MaterialInput, ctx: EditContext): Material {
  const project = ownProject(t, owner, projectId);
  const material: Material = { ...checkedMaterial(t, owner, input), id: ctx.newId(), owner_id: owner.id, project_id: project.id };
  t.materials.push(material);
  touch(project, ctx);
  return material;
}

/** Saves a material's row, whole, as the table's form holds it. */
export function updateMaterial(t: Tables, owner: Profile, materialId: UUID, input: MaterialInput, ctx: EditContext): Material {
  const material = ownRow(t.materials, owner, materialId, "material");
  Object.assign(material, checkedMaterial(t, owner, input));
  const project = projectOfRow(t, owner, material.project_id);
  if (project) touch(project, ctx);
  return material;
}

/** Deletes a material. Range plan cells that used it keep the fabric's name and lose only the link. */
export function deleteMaterial(t: Tables, owner: Profile, materialId: UUID, ctx: EditContext): Material {
  const material = ownRow(t.materials, owner, materialId, "material");
  for (const plan of t.range_plans) {
    if (plan.project_id !== material.project_id) continue;
    for (const look of plan.looks) {
      for (const cell of Object.values(look.cells)) if (cell?.material_id === material.id) cell.material_id = null;
    }
  }
  removeRow(t.materials, material);
  const project = projectOfRow(t, owner, material.project_id);
  if (project) touch(project, ctx);
  return material;
}

// ---------------------------------------------------------------------------------------
// Fittings (Fit Log, §5.6)
// ---------------------------------------------------------------------------------------

export interface NewFittingInput {
  look_no: number;
  /** Default: one after the look's last fitting (nextFitNo). */
  fit_no?: number;
  fitted_on: string;
  /** Front, side and back, each in its place; a view without a photo is null. */
  photo_item_ids?: (UUID | null)[];
  issues?: string;
  changes?: string;
  next_steps?: string;
}

export type FittingPatch = Partial<FittingInput>;

/** The range plan's number of looks, or null without a plan (validateFitting's lookCount). */
function planLookCount(t: Tables, projectId: UUID): number | null {
  return t.range_plans.find((plan) => plan.project_id === projectId)?.looks.length ?? null;
}

function checkedFitting(t: Tables, owner: Profile, projectId: UUID, input: FittingInput, selfId: UUID | null): FittingInput {
  const others = t.fittings.filter((fitting) => fitting.project_id === projectId && fitting.id !== selfId);
  const problems = validateFitting(input, others, planLookCount(t, projectId));
  if (problems.length > 0) throw new EditError(problems[0].message);
  return {
    ...input,
    photo_item_ids: ownPhotoSlots(t, owner, input.photo_item_ids, MAX_FIT_PHOTOS),
    issues: input.issues.replace(/\r\n?/g, "\n").trim(),
    changes: input.changes.replace(/\r\n?/g, "\n").trim(),
    next_steps: input.next_steps.replace(/\r\n?/g, "\n").trim(),
  };
}

/** "Log fitting N": a new fitting of one look, numbered after its last unless the form says otherwise. */
export function createFitting(t: Tables, owner: Profile, projectId: UUID, input: NewFittingInput, ctx: EditContext): FittingRow {
  const project = ownProject(t, owner, projectId);
  const own = t.fittings.filter((fitting) => fitting.project_id === project.id);
  const fields = checkedFitting(
    t,
    owner,
    project.id,
    {
      look_no: input.look_no,
      fit_no: input.fit_no ?? nextFitNo(own, input.look_no),
      fitted_on: input.fitted_on,
      photo_item_ids: input.photo_item_ids ?? [],
      issues: input.issues ?? "",
      changes: input.changes ?? "",
      next_steps: input.next_steps ?? "",
    },
    null,
  );
  const fitting: FittingRow = { ...fields, id: ctx.newId(), owner_id: owner.id, project_id: project.id, measured: {} };
  t.fittings.push(fitting);
  touch(project, ctx);
  return fitting;
}

export function updateFitting(t: Tables, owner: Profile, fittingId: UUID, patch: FittingPatch, ctx: EditContext): FittingRow {
  const fitting = ownRow(t.fittings, owner, fittingId, "fitting");
  const merged: FittingInput = {
    look_no: patch.look_no ?? fitting.look_no,
    fit_no: patch.fit_no ?? fitting.fit_no,
    fitted_on: patch.fitted_on ?? fitting.fitted_on,
    photo_item_ids: patch.photo_item_ids ?? fitting.photo_item_ids,
    issues: patch.issues ?? fitting.issues,
    changes: patch.changes ?? fitting.changes,
    next_steps: patch.next_steps ?? fitting.next_steps,
  };
  Object.assign(fitting, checkedFitting(t, owner, fitting.project_id, merged, fitting.id));
  const project = projectOfRow(t, owner, fitting.project_id);
  if (project) touch(project, ctx);
  return fitting;
}

/**
 * What was measured on the toile at a fitting, point code to cm, as the Fit Log holds it: it
 * replaces what was saved before, so a point cleared on the screen is cleared here
 * (cleanMeasured leaves out anything that is not a measurement).
 */
export function setFitMeasured(t: Tables, owner: Profile, fittingId: UUID, measured: FitMeasured, ctx: EditContext): FittingRow {
  const fitting = ownRow(t.fittings, owner, fittingId, "fitting");
  fitting.measured = cleanMeasured(measured);
  const project = projectOfRow(t, owner, fitting.project_id);
  if (project) touch(project, ctx);
  return fitting;
}

export function deleteFitting(t: Tables, owner: Profile, fittingId: UUID, ctx: EditContext): FittingRow {
  const fitting = ownRow(t.fittings, owner, fittingId, "fitting");
  removeRow(t.fittings, fitting);
  const project = projectOfRow(t, owner, fitting.project_id);
  if (project) touch(project, ctx);
  return fitting;
}

// ---------------------------------------------------------------------------------------
// Print exports (Print Studio, §6)
// ---------------------------------------------------------------------------------------

export interface PrintExportInput {
  /** Set by the caller when the file is saved under the export's id first. */
  id?: UUID;
  project_id: UUID | null;
  preset: PresetId;
  /** What it was made from: a picture (the default), or the project's own PDF or tech pack PDF. */
  source_kind?: PrintSourceKind;
  /** The picture it was made from: one of the student's items. Required for a picture; ignored for a project's PDFs. */
  source_item_id: UUID | null;
  /** The print check when it was exported; an error blocks the export. */
  preflight: PreflightCheck[];
  /** "{owner_id}/{export_id}.{ext}", where the exported file was saved. */
  storage_path: string;
}

const PRINT_SOURCE_KINDS: readonly PrintSourceKind[] = ["item", "project_pdf", "tech_pack_pdf"];

/** Records an export. Refused while the print check has an error (docs/SCREENS.md §26). */
export function recordPrintExport(t: Tables, owner: Profile, input: PrintExportInput, ctx: EditContext): PrintExport {
  if (!isPresetId(input.preset)) throw new EditError("Choose what to print.");
  const project = input.project_id === null ? null : ownProject(t, owner, input.project_id);
  const kind: PrintSourceKind = input.source_kind ?? "item";
  if (!PRINT_SOURCE_KINDS.includes(kind)) throw new EditError("Choose what to print.");
  if (kind !== "item" && !project) throw new EditError("Choose the project to print.");
  if (kind === "item" && !input.source_item_id) throw new EditError("Choose the picture to print.");
  const source = kind === "item" && input.source_item_id ? ownItem(t, owner, input.source_item_id) : null;
  const preflight = cleanPreflight(input.preflight);
  if (preflight.some((check) => check.status === "error")) throw new EditError("Fix the errors in the print check before you export.");
  const id = input.id ?? ctx.newId();
  if (t.print_exports.some((row) => row.id === id)) throw new EditError("That export was saved already.");
  if (typeof input.storage_path !== "string" || !input.storage_path.startsWith(`${owner.id}/${id}.`)) {
    throw new EditError("That file is not yours to save.");
  }
  const row: PrintExport = {
    id,
    owner_id: owner.id,
    project_id: project?.id ?? null,
    preset: input.preset,
    source_kind: kind,
    source_item_id: source?.id ?? null,
    preflight,
    storage_path: input.storage_path,
    partner_id: null,
    sent_at: null,
    created_at: ctx.now,
  };
  t.print_exports.push(row);
  if (project) touch(project, ctx);
  return row;
}

/**
 * "Send to a printer": records the send (docs/SCREENS.md §26: "Each send is recorded"). A
 * bracketed placeholder partner, or none, is recorded as no partner (never a placeholder id).
 * Sending an export already sent records the new send as a row of its own.
 */
export function sendPrintExport(t: Tables, owner: Profile, exportId: UUID, partnerId: string | null, ctx: EditContext): PrintExport {
  const row = ownRow(t.print_exports, owner, exportId, "export");
  let partner: string | null = null;
  if (partnerId !== null) {
    const found = t.print_partners.find((candidate) => candidate.id === partnerId && candidate.active);
    if (!found) throw new EditError("That print partner is not on the list.");
    partner = isPlaceholderPartner(found) ? null : found.id;
  }
  if (row.sent_at === null) {
    row.partner_id = partner;
    row.sent_at = ctx.now;
    return row;
  }
  const again: PrintExport = { ...structuredClone(row), id: ctx.newId(), partner_id: partner, sent_at: ctx.now, created_at: ctx.now };
  t.print_exports.push(again);
  return again;
}
