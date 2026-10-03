import { sampleEvents } from "../mock/events";
import { mockId } from "../mock/ids";
import { seedCraftSources, seedResearchPlaces } from "../mock/research";
import * as toolkit from "../mock/toolkit";
import type { Item, Project } from "../types";
import { STEP_3_TABLES, type Tables } from "./tables";

// How a store written by older code catches up with this one (docs/DATA_MODEL.md, "The local
// store"). The file records the seed version it was written at; each step below upgrades the
// tables from the version before it to its own version, in place, keeping every row the
// student made. db.ts applies the missing steps in order when it reads an older file and
// writes the result once. Pure, so the steps run in the tests on the seed.
//
// Add a step whenever SEED_VERSION goes up: the key is the version it produces. Rows written
// before a column existed get the column's default; never drop or reset what is there.

export type Migration = (tables: Tables) => void;

export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // M5: items gain alt_text (the description public pages read out for a picture).
  2: (tables) => {
    for (const item of tables.items) item.alt_text ??= null;
  },
  // N2–N6: the toolkit, Print Studio, AI log and research tables, and items gain credit,
  // licence and source_ref (null on every row there is). The shared rows every store holds
  // join: the print partner placeholders, the curated craft sources and the research places.
  // The personas' demo rows join only where their student and project are still there, so
  // each tool opens on something (addDemoRows).
  3: (tables) => {
    for (const item of tables.items) {
      item.credit ??= null;
      item.licence ??= null;
      item.source_ref ??= null;
    }
    const all = tables as unknown as Record<string, unknown[] | undefined>;
    for (const name of STEP_3_TABLES) all[name] ??= [];
    addMissing(tables.print_partners, toolkit.placeholderPartners());
    addMissing(tables.craft_sources, seedCraftSources());
    addMissing(tables.research_places, seedResearchPlaces());
    addDemoRows(tables);
  },
  // Round 3: fittings gain measured, what was measured on the toile at each point ({} on
  // every fitting there is).
  4: (tables) => {
    for (const fitting of tables.fittings) fitting.measured ??= {};
  },
  // Round 3 (docs/plans/round3/DECISIONS.md): the columns M6, M7, M8 and the toolkit follow-ups
  // need, each with its empty default on every row there is; the two demo assets that could
  // never finish leave; three curated sources become papers; and the prototype students get
  // sample visits for Front Row (seed data, as the seed has them; never for another student).
  5: (tables) => upgradeToFive(tables, new Date()),
};

/** The seed's demo generated assets that never finish: a "Ready" ad with no file, a reel "Rendering" for good. */
export const RETIRED_DEMO_ASSETS: readonly string[] = [mockId(701), mockId(702)];

/** Curated craft sources that are research papers (journal articles), not articles. */
export const PAPER_SOURCES: readonly string[] = ["karuppur-ijtk", "kovai-ijtk", "ajrakh-tsa-dua"];

/** Step 5, with the clock the sample visits are dated from (the tests fix it). */
export function upgradeToFive(tables: Tables, now: Date): void {
  for (const event of tables.events) event.stage_ms ??= null;
  for (const item of tables.items) item.cutout_path ??= null;
  for (const action of tables.ai_actions) action.tokens_in_raw ??= null;
  for (const fitting of tables.fittings) fitting.measured ??= {};
  for (const row of tables.print_exports) row.source_kind ??= "item";
  for (const doc of tables.craft_docs) doc.added_to_portfolio ??= false;
  for (const colorway of tables.colorways) colorway.name ??= null;
  for (const sample of tables.samples) sample.title ??= null;
  for (const stage of tables.project_stages) stage.assistant_notes ??= [];
  // Only the demo rows themselves: a row with a file is the student's.
  tables.generated_assets = tables.generated_assets.filter(
    (asset) => !(RETIRED_DEMO_ASSETS.includes(asset.id) && asset.storage_path === null),
  );
  for (const source of tables.craft_sources) if (PAPER_SOURCES.includes(source.id)) source.kind = "paper";
  tables.events.push(...sampleEvents(tables, now));
}

/** Adds each row whose id the table does not have yet. */
function addMissing<T extends { id: string }>(table: T[], rows: readonly T[]): void {
  const ids = new Set(table.map((row) => row.id));
  for (const row of rows) if (!ids.has(row.id)) table.push(structuredClone(row));
}

/**
 * The seed's toolkit rows (src/lib/mock/toolkit.ts) added to a store that had no toolkit yet,
 * so Aditi's and Kabir's tools open on something. A row joins only when its student and its
 * project are in the store (the project still theirs) and its id is free; references to items
 * or rows the store lacks are dropped, and a row that needs a missing item (a repeat's motif,
 * a colorway's print) is left out. Nothing is added to the student's own tables (items,
 * projects, stages), and a store without the personas gets no demo rows at all.
 */
export function addDemoRows(tables: Tables): void {
  const projectOf = (id: string | null, ownerId: string): Project | null => {
    if (!tables.profiles.some((profile) => profile.id === ownerId)) return null;
    return tables.projects.find((project) => project.id === id && project.owner_id === ownerId) ?? null;
  };
  const ownItem = (id: string | null, ownerId: string): string | null =>
    id !== null && tables.items.some((item: Item) => item.id === id && item.owner_id === ownerId) ? id : null;
  const ownItems = (ids: readonly string[], ownerId: string) => ids.filter((id) => ownItem(id, ownerId) !== null);
  const free = <T extends { id: string }>(table: readonly T[], id: string) => !table.some((row) => row.id === id);

  for (const row of structuredClone(toolkit.repeats)) {
    if (!projectOf(row.project_id, row.owner_id) || !free(tables.repeats, row.id)) continue;
    if (!ownItem(row.motif_item_id, row.owner_id)) continue;
    tables.repeats.push({ ...row, output_item_id: ownItem(row.output_item_id, row.owner_id) });
  }
  for (const row of structuredClone(toolkit.colorways)) {
    if (!projectOf(row.project_id, row.owner_id) || !free(tables.colorways, row.id)) continue;
    if (!ownItem(row.source_item_id, row.owner_id)) continue;
    const repeat = tables.repeats.find((candidate) => candidate.id === row.repeat_id && candidate.owner_id === row.owner_id);
    tables.colorways.push({ ...row, repeat_id: repeat ? repeat.id : null, output_item_id: ownItem(row.output_item_id, row.owner_id) });
  }
  for (const row of structuredClone(toolkit.weaveDrafts)) {
    if (projectOf(row.project_id, row.owner_id) && free(tables.weave_drafts, row.id)) tables.weave_drafts.push(row);
  }
  for (const row of structuredClone(toolkit.samples)) {
    const project = projectOf(row.project_id, row.owner_id);
    if (!project || !free(tables.samples, row.id)) continue;
    const hasStage = tables.project_stages.some((stage) => stage.project_id === project.id && stage.stage === row.stage);
    tables.samples.push({ ...row, stage: hasStage ? row.stage : null, photo_item_ids: ownItems(row.photo_item_ids, row.owner_id) });
  }
  for (const row of structuredClone(toolkit.craftDocs)) {
    if (!projectOf(row.project_id, row.owner_id) || !free(tables.craft_docs, row.id)) continue;
    tables.craft_docs.push({
      ...row,
      steps: row.steps.map((step) => ({ ...step, photo_item_ids: ownItems(step.photo_item_ids, row.owner_id) })),
      motifs: row.motifs.map((motif) => ({ ...motif, item_id: ownItem(motif.item_id, row.owner_id) })),
    });
  }
  for (const row of structuredClone(toolkit.materials)) {
    if (!projectOf(row.project_id, row.owner_id) || !free(tables.materials, row.id)) continue;
    tables.materials.push({ ...row, swatch_item_id: ownItem(row.swatch_item_id, row.owner_id) });
  }
  for (const row of structuredClone(toolkit.rangePlans)) {
    if (!projectOf(row.project_id, row.owner_id)) continue;
    if (tables.range_plans.some((plan) => plan.project_id === row.project_id)) continue;
    for (const look of row.looks) {
      for (const cell of Object.values(look.cells)) {
        if (!cell) continue;
        cell.sketch_item_id = ownItem(cell.sketch_item_id, row.owner_id);
        const material = tables.materials.find((candidate) => candidate.id === cell.material_id && candidate.project_id === row.project_id);
        cell.material_id = material ? material.id : null;
      }
    }
    tables.range_plans.push(row);
  }
  for (const row of structuredClone(toolkit.fittings)) {
    if (!projectOf(row.project_id, row.owner_id) || !free(tables.fittings, row.id)) continue;
    // A look keeps one fitting per number: the store's own wins.
    const taken = tables.fittings.some(
      (fitting) => fitting.project_id === row.project_id && fitting.look_no === row.look_no && fitting.fit_no === row.fit_no,
    );
    if (!taken) tables.fittings.push({ ...row, photo_item_ids: row.photo_item_ids.map((id) => ownItem(id, row.owner_id)) });
  }
}

export type Upgrade =
  /** Nothing to do: the file is at this version, or newer (written by newer code; read as is). */
  | { status: "current" }
  /** The tables were upgraded in place to `version`. */
  | { status: "upgraded"; version: number }
  /** A step between the file's version and this one is missing: the store cannot be kept. */
  | { status: "missing"; step: number };

/**
 * Upgrades tables written at `from` to `to`, in place, one step at a time. Checks that every
 * step exists before running any, so a missing step leaves the tables untouched.
 */
export function upgradeTables(
  tables: Tables,
  from: number,
  to: number,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
): Upgrade {
  // A file with no version predates versioning: no step leads from it.
  if (!Number.isInteger(from)) return { status: "missing", step: 1 };
  if (from >= to) return { status: "current" };
  for (let version = from + 1; version <= to; version++) {
    if (!migrations[version]) return { status: "missing", step: version };
  }
  for (let version = from + 1; version <= to; version++) migrations[version](tables);
  return { status: "upgraded", version: to };
}
