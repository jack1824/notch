import type { PaletteSuggestionsInput } from "../ai/capabilities/palette-suggestions";
import type { RangeCriticCapabilityInput } from "../ai/capabilities/range-critic";
import type { CheckSubject, TechnicalCheckerInput } from "../ai/capabilities/technical-checker";
import type { Note } from "../ai/capabilities/shared";
import { techPackForLook } from "../fit/compare";
import { rangeCriticInput } from "../range/critic";
import { rangePieces } from "../range/looks";
import { EditError } from "../store/edits";
import { nearestName } from "../palette";
import type { Item, TechPack, UUID } from "../types";
import { projectItems, stageNotes, typedNotes, withheldNamesOf, type AssistantScope } from "./context";
import { NeedsInput } from "./inputs";
import { techPackRules } from "./tech-pack-rules";

// The inputs of the Assistant's tool capabilities (docs/BRANCH_AI_PLAN.md §7.2): the Range
// Critic on the project's range plan, and the technical checker on its tech pack (with the
// fittings measured against it) or on a Repeat Maker repeat with its saved print check. Built
// from the store for the signed-in student's own project (pure, like inputs.ts), with the
// item ids of the pictures a vision model may read: the route loads those from her files.

const cut = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 2).trimEnd()} …`);

/** The concept the range is read against: the Concept stage's own text when the project has one, else the project's description. */
function conceptOf(scope: AssistantScope): string | null {
  const notes = stageNotes(scope, { withBrief: false });
  const concept = notes.find((note) => note.ref === "concept")?.text ?? "";
  const text = concept.trim() || scope.project.description.trim();
  return text ? cut(text, 4_000) : null;
}

export interface ToolInput<I> {
  input: I;
  /** The items whose pictures a vision model may read, most useful first. */
  pictureIds: UUID[];
}

/** The project's range plan for the Range Critic. Refused before any call when the plan has no pieces yet. */
export function rangeCriticInputFor(scope: AssistantScope, request: string | null): ToolInput<RangeCriticCapabilityInput> {
  const { t, owner, project } = scope;
  const plan = t.range_plans.find((candidate) => candidate.project_id === project.id && candidate.owner_id === owner.id);
  if (!plan || plan.looks.length === 0 || rangePieces(plan.looks).length === 0) {
    throw new NeedsInput("Fill a few looks in the Range Planner first. The Range Critic reads your plan, not an empty grid.");
  }
  const materials = t.materials.filter((material) => material.project_id === project.id && material.owner_id === owner.id);
  const read = rangeCriticInput(plan.looks.slice(0, 60), { materials });
  // Only the student's own pictures are named as sketches.
  const own = new Set(t.items.filter((item) => item.owner_id === owner.id && item.kind === "image").map((item) => item.id));
  const sketchIds = read.sketch_item_ids.filter((id) => own.has(id)).slice(0, 120);
  return {
    input: {
      ...read,
      looks: read.looks.map((look) => ({
        ...look,
        title: cut(look.title, 120),
        pieces: look.pieces.map((piece) => ({
          ...piece,
          category: cut(piece.category, 80),
          fabric: piece.fabric ? cut(piece.fabric, 80) : null,
          color: piece.color ? { name: cut(piece.color.name, 60), hex: piece.color.hex } : null,
          sketch_item_id: piece.sketch_item_id && own.has(piece.sketch_item_id) ? piece.sketch_item_id : null,
        })),
      })),
      checks: read.checks.slice(0, 40).map((check) => ({ ...check, finding: cut(check.finding, 300) })),
      sketch_item_ids: sketchIds,
      concept: conceptOf(scope),
      request: request?.trim() ? cut(request.trim(), 500) : null,
      withheld_names: withheldNamesOf(t, owner, project),
    },
    pictureIds: sketchIds,
  };
}

/** The notes the checker reads beside the data: the stage it was asked from first, then the others, her own words only. */
function checkNotes(scope: AssistantScope, prefer: string | null): Note[] {
  const stages = stageNotes(scope, { withBrief: false });
  return [...stages.filter((note) => note.ref === prefer), ...stages.filter((note) => note.ref !== prefer), ...typedNotes(scope)]
    .slice(0, 20)
    .map((note) => ({ ...note, text: cut(note.text, 4_000) }));
}

/** What a technical check is about, as the student chose it (or the route picked for the stage). */
export interface CheckChoice {
  subject: CheckSubject | null;
  /** A look of the range plan: its fittings are checked against the pack. */
  lookNo: number | null;
  /** A repeat to check; else the project's newest with a saved print check. */
  repeatId: UUID | null;
}

/** The project's tech pack as data, with the fittings of the look it is for. */
function techPackCheck(scope: AssistantScope, pack: TechPack, lookNo: number | null): ToolInput<TechnicalCheckerInput> {
  const { t, owner, project } = scope;
  const fittings = t.fittings.filter((fitting) => fitting.project_id === project.id && fitting.owner_id === owner.id);
  // The look this pack is for: the one asked about when the pack names it, else the one its name gives.
  const packLook = [...new Set(fittings.map((fitting) => fitting.look_no))].find((no) => techPackForLook([pack], no) === pack) ?? null;
  const look = lookNo ?? packLook;
  const lookFittings = look === null ? [] : fittings.filter((fitting) => fitting.look_no === look);
  const rules = techPackRules(pack, lookFittings);
  const flats = [pack.flats.front, pack.flats.back].filter((id): id is UUID => id !== null);
  return {
    input: {
      subject: "tech_pack",
      data: {
        look_name: cut(pack.look_name, 120),
        sizes: pack.sizes.slice(0, 12),
        sample_size: pack.sample_size,
        measurements: pack.measurements.slice(0, 40).map((point) => ({
          code: cut(point.code, 4),
          name: cut(point.name, 80),
          tolerance_cm: point.tolerance,
          values_cm: Object.fromEntries(pack.sizes.slice(0, 12).map((size) => [size, point.values[size] ?? null])),
        })),
        bill_of_materials: pack.bom.slice(0, 40).map((line) => ({ item: cut(line.item, 80), details: cut(line.details, 160), qty: cut(line.qty, 40) })),
        flats: {
          front: pack.flats.front ? "the student's drawing" : "Notch's outline",
          back: pack.flats.back ? "the student's drawing" : "Notch's outline",
          callouts: pack.flats.callouts.slice(0, 40).map((callout) => ({ flat: callout.flat, label: cut(callout.label, 60) })),
        },
        fittings: lookFittings
          .sort((a, b) => a.fit_no - b.fit_no)
          .slice(-4)
          .map((fitting) => ({
            look: fitting.look_no,
            fit: fitting.fit_no,
            measured_cm: Object.fromEntries(Object.entries(fitting.measured).filter((entry): entry is [string, number] => typeof entry[1] === "number")),
            issues: cut(fitting.issues, 600),
            changes: cut(fitting.changes, 600),
          })),
      },
      rules,
      notes: checkNotes(scope, scope.stage?.stage ?? null),
      use: look === null ? null : `Look ${look}`,
      picture_item_ids: flats,
      withheld_names: withheldNamesOf(t, owner, project),
    },
    pictureIds: flats,
  };
}

/** A repeat with its saved print check (the Repeat Maker runs it before every save). */
function repeatCheck(scope: AssistantScope, repeatId: UUID | null): ToolInput<TechnicalCheckerInput> {
  const { t, owner, project } = scope;
  const repeats = t.repeats
    .filter((repeat) => repeat.project_id === project.id && repeat.owner_id === owner.id && repeat.preflight && repeat.preflight.length > 0)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const repeat = repeatId ? repeats.find((candidate) => candidate.id === repeatId) : repeats[0];
  if (!repeat) {
    if (repeatId) throw new EditError("That repeat is not in this project.");
    // A repeat saved before the print check ran with every save: saving it again checks it.
    const unchecked = t.repeats.some((candidate) => candidate.project_id === project.id && candidate.owner_id === owner.id);
    throw new NeedsInput(
      unchecked
        ? "Open your repeat in the Repeat Maker and save it again. The check reads the print check that runs when you save."
        : "Save a repeat in the Repeat Maker first. The check reads its print check and settings.",
    );
  }
  const motif = t.items.find((item) => item.id === repeat.motif_item_id && item.owner_id === owner.id);
  const tile = repeat.output_item_id ?? repeat.motif_item_id;
  return {
    input: {
      subject: "repeat",
      data: {
        motif: motif?.title ? cut(motif.title, 120) : null,
        layout: repeat.layout,
        offset_x_pct: repeat.offset_x_pct,
        offset_y_pct: repeat.offset_y_pct,
        tile_cm: { width: repeat.tile_w_cm, height: repeat.tile_h_cm },
        dpi: repeat.dpi,
        fabric_width_cm: repeat.settings.fabric_width_cm ?? null,
        background: repeat.settings.background,
      },
      rules: (repeat.preflight ?? []).slice(0, 40).map((check) => ({
        id: check.id,
        status: check.status,
        title: cut(check.title, 120),
        message: cut(check.message, 400),
        location: null,
      })),
      notes: checkNotes(scope, scope.stage?.stage ?? null),
      use: null,
      picture_item_ids: [tile],
      withheld_names: withheldNamesOf(t, owner, project),
    },
    pictureIds: [tile],
  };
}

/**
 * The technical check the student asked for: the tech pack (with a look's fittings), or a
 * repeat. Without a subject: the tech pack when the project has one, else its newest repeat.
 */
export function technicalCheckInputFor(scope: AssistantScope, choice: CheckChoice): ToolInput<TechnicalCheckerInput> {
  const pack = scope.t.tech_packs.find((candidate) => candidate.project_id === scope.project.id) ?? null;
  const hasRepeat = scope.t.repeats.some((repeat) => repeat.project_id === scope.project.id && repeat.owner_id === scope.owner.id && (repeat.preflight?.length ?? 0) > 0);
  const subject = choice.subject ?? (choice.repeatId ? "repeat" : pack ? "tech_pack" : hasRepeat ? "repeat" : "tech_pack");
  if (subject === "repeat") return repeatCheck(scope, choice.repeatId);
  if (subject === "weave_draft") throw new NeedsInput("Weave drafts are checked in the Weave Draft Studio: its float check runs as you draft.");
  if (!pack) throw new NeedsInput("Start the tech pack first. The check reads its measurements, bill of materials and flats.");
  return techPackCheck(scope, pack, choice.lookNo);
}

/** The most references a palette suggestion reads. */
export const MAX_PALETTE_REFERENCES = 24;

/**
 * The colors of the student's references for "Suggest palettes from my references": the
 * project's pictures with a palette first (its stages and references strip), then, when the
 * project has fewer than three, her newest Swatchbook pictures with one. Each picture's palette
 * was read by code when she saved it. Refused before any call when there is none.
 */
export function paletteSuggestionsInputFor(
  scope: AssistantScope,
  choice: { printColors: readonly { hex: string }[]; request: string | null },
): PaletteSuggestionsInput {
  const { t, owner, project } = scope;
  const colored = (item: Item) => item.kind === "image" && item.palette.length > 0;
  const inProject = projectItems(t, owner, project).filter(colored);
  const seen = new Set(inProject.map((item) => item.id));
  const more =
    inProject.length >= 3
      ? []
      : t.items
          .filter((item) => item.owner_id === owner.id && colored(item) && !seen.has(item.id))
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const references = [...inProject, ...more].slice(0, MAX_PALETTE_REFERENCES).map((item) => ({
    id: item.id,
    title: item.title?.trim() ? cut(item.title.trim(), 200) : item.source_label?.trim() ? cut(item.source_label.trim(), 200) : null,
    colors: item.palette.slice(0, 8).map((color) => ({ name: cut(color.name, 40), hex: color.hex.toUpperCase() })),
  }));
  if (references.length === 0) {
    throw new NeedsInput("Save a few pictures to this project first. Palettes are suggested from the colors of your own references.");
  }
  return {
    references,
    project_palette: project.palette.slice(0, 12).map((color) => ({ name: cut(color.name, 40), hex: color.hex.toUpperCase() })),
    // The print's colors come from the browser as hexes only; Notch names them.
    print_colors: [...new Set(choice.printColors.map((color) => color.hex.toUpperCase()))]
      .filter((hex) => /^#[0-9A-F]{6}$/.test(hex))
      .slice(0, 16)
      .map((hex) => ({ name: nearestName(hex).name, hex })),
    request: choice.request?.trim() ? cut(choice.request.trim(), 500) : null,
    withheld_names: withheldNamesOf(t, owner, project),
  };
}
