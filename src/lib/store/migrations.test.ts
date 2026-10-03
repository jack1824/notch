import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { addDemoRows, MIGRATIONS, upgradeTables } from "./migrations";
import { buildSeed, buildSeed as seedTables, SEED_VERSION } from "./seed";
import { STEP_3_TABLES, type Tables } from "./tables";

const KABIR = "00000000-0000-4000-8000-000000000102";

/** The seed as a version 2 store holds it: no step 3 tables, no research columns on items. */
function versionTwo(): Tables {
  const tables = buildSeed() as unknown as Record<string, unknown>;
  for (const name of STEP_3_TABLES) delete tables[name];
  for (const item of tables.items as Record<string, unknown>[]) {
    delete item.credit;
    delete item.licence;
    delete item.source_ref;
  }
  return tables as unknown as Tables;
}

// Every version the seed has had leads to this one, and each step keeps what is there.

describe("MIGRATIONS", () => {
  it("has a step for every version after the first", () => {
    for (let version = 2; version <= SEED_VERSION; version++) expect(MIGRATIONS[version]).toBeTypeOf("function");
  });

  it("2: gives items without alt_text an empty one and keeps those that have one", () => {
    const tables = buildSeed();
    const described = tables.items.find((item) => item.alt_text !== null)!;
    for (const item of tables.items) if (item !== described) delete (item as Partial<typeof item>).alt_text;
    MIGRATIONS[2](tables);
    expect(tables.items.filter((item) => item !== described).every((item) => item.alt_text === null)).toBe(true);
    expect(described.alt_text).toBeTruthy();
  });
});

describe("MIGRATIONS[3]", () => {
  it("adds the step 3 tables and columns, and keeps every row there is", () => {
    const tables = versionTwo();
    const before = structuredClone(tables);
    MIGRATIONS[3](tables);
    for (const name of STEP_3_TABLES) expect(Array.isArray(tables[name]), name).toBe(true);
    expect(tables.items.map((item) => item.id)).toEqual(before.items.map((item) => item.id));
    for (const item of tables.items) expect([item.credit, item.licence, item.source_ref]).toEqual([null, null, null]);
    // The student's tables are exactly as they were, apart from the new columns.
    for (const name of ["profiles", "projects", "project_stages", "project_items", "tech_packs", "generated_assets", "events", "calendar_entries"] as const) {
      expect(tables[name], name).toEqual(before[name]);
    }
    expect(tables.items).toEqual(before.items.map((item) => ({ ...item, credit: null, licence: null, source_ref: null })));
  });

  it("brings in the shared rows and the personas' demo rows, as the seed has them", () => {
    const tables = versionTwo();
    MIGRATIONS[3](tables);
    const seed = buildSeed();
    for (const name of STEP_3_TABLES) expect(tables[name], name).toEqual(seed[name]);
  });

  it("keeps a value already there and adds nothing twice", () => {
    const tables = versionTwo();
    tables.items[0].credit = "Kept";
    MIGRATIONS[3](tables);
    const once = structuredClone(tables);
    MIGRATIONS[3](tables);
    expect(tables).toEqual(once);
    expect(tables.items[0].credit).toBe("Kept");
  });

  it("adds no demo rows for a store without the personas", () => {
    const tables = versionTwo();
    tables.profiles = tables.profiles.filter((profile) => profile.id !== ID.aditi && profile.id !== KABIR);
    MIGRATIONS[3](tables);
    for (const name of ["repeats", "colorways", "weave_drafts", "samples", "craft_docs", "range_plans", "materials", "fittings"] as const) {
      expect(tables[name], name).toEqual([]);
    }
    // The shared rows still join.
    expect(tables.craft_sources.length).toBe(89);
    expect(tables.print_partners.length).toBe(4);
  });

  it("leaves out rows whose project is gone or another student's, and drops missing items", () => {
    const tables = versionTwo();
    // Monsoon was deleted; the kora swatch too; Kabir's project went to someone else.
    tables.projects = tables.projects.filter((project) => project.id !== ID.project.monsoon);
    tables.items = tables.items.filter((item) => item.id !== ID.item.koraSwatch);
    const indigo = tables.projects.find((project) => project.owner_id === KABIR)!;
    indigo.owner_id = ID.aditi;
    MIGRATIONS[3](tables);
    expect(tables.repeats).toEqual([]);
    expect(tables.colorways).toEqual([]);
    expect(tables.craft_docs).toEqual([]);
    expect(tables.weave_drafts).toHaveLength(1);
    expect(tables.samples.map((sample) => sample.photo_item_ids)).toEqual([[]]);
    expect([tables.range_plans, tables.materials, tables.fittings]).toEqual([[], [], []]);
  });

  it("never replaces the student's own rows", () => {
    const tables = versionTwo();
    const seed = buildSeed();
    const own = { ...structuredClone(seed.fittings[0]), id: "mine", issues: "My own notes" };
    const plan = { ...structuredClone(seed.range_plans[0]), looks: [] };
    (tables as Partial<Tables>).fittings = [own];
    (tables as Partial<Tables>).range_plans = [plan];
    (tables as Partial<Tables>).repeats = [{ ...structuredClone(seed.repeats[0]), dpi: 150 }];
    MIGRATIONS[3](tables);
    // Look 4's fit 1 is the student's; only the demo fit 2 joins.
    expect(tables.fittings.map((fitting) => [fitting.id, fitting.fit_no])).toEqual([
      ["mine", 1],
      [seed.fittings[1].id, 2],
    ]);
    expect(tables.range_plans).toEqual([plan]);
    expect(tables.repeats.map((repeat) => repeat.dpi)).toEqual([150]);
  });

  it("drops a demo row's link to a row the store does not have", () => {
    const tables = versionTwo();
    MIGRATIONS[3](tables);
    const seed = buildSeed();
    // The demo repeat and materials cannot join: their ids are taken by other rows of Aditi's.
    tables.repeats = [{ ...seed.repeats[0], project_id: ID.project.kolam }];
    tables.colorways = [];
    tables.materials = seed.materials.map((material) => ({ ...material, owner_id: ID.aditi, project_id: ID.project.kolam }));
    tables.range_plans = [];
    addDemoRows(tables);
    expect(tables.colorways).toHaveLength(1);
    expect(tables.colorways[0].repeat_id).toBe(seed.repeats[0].id);
    const cells = tables.range_plans[0].looks.flatMap((look) => Object.values(look.cells)).filter((cell) => cell !== null);
    expect(cells.every((cell) => cell.material_id === null)).toBe(true);
    expect(cells.some((cell) => cell.fabric === "Denim")).toBe(true);
  });

  it("joins the demo rows again where they are missing", () => {
    const tables = versionTwo();
    MIGRATIONS[3](tables);
    tables.repeats = [];
    tables.colorways = [];
    addDemoRows(tables);
    expect(tables.colorways[0]?.repeat_id).toBe(tables.repeats[0]?.id);
  });
});

describe("MIGRATIONS[4]", () => {
  it("gives every fitting an empty measured and keeps one already there", () => {
    const tables = buildSeed();
    const [first, second] = tables.fittings;
    delete (first as Partial<typeof first>).measured;
    second.measured = { A: 116 };
    const before = structuredClone(tables);
    MIGRATIONS[4](tables);
    expect(first.measured).toEqual({});
    expect(second.measured).toEqual({ A: 116 });
    // Nothing else changes (toEqual reads a missing measured as undefined).
    const withoutMeasured = (fittings: Tables["fittings"]) => fittings.map((fitting) => ({ ...fitting, measured: undefined }));
    expect(withoutMeasured(tables.fittings)).toEqual(withoutMeasured(before.fittings));
  });
});

describe("upgradeTables", () => {
  /** The seed without its sample visits, so the steps' own rows are the only events. */
  const buildSeed = (): Tables => ({ ...seedTables(), events: [] });
  const steps = {
    2: (t: Tables) => void t.events.push({ id: "two" } as never),
    3: (t: Tables) => void t.events.push({ id: "three" } as never),
  };

  it("runs the missing steps in order", () => {
    const tables = buildSeed();
    expect(upgradeTables(tables, 1, 3, steps)).toEqual({ status: "upgraded", version: 3 });
    expect(tables.events.map((event) => event.id)).toEqual(["two", "three"]);
  });

  it("leaves a store at this version or newer alone", () => {
    const tables = buildSeed();
    expect(upgradeTables(tables, 3, 3, steps)).toEqual({ status: "current" });
    expect(upgradeTables(tables, 4, 3, steps)).toEqual({ status: "current" });
    expect(tables.events).toEqual([]);
  });

  it("changes nothing when a step is missing", () => {
    const tables = buildSeed();
    expect(upgradeTables(tables, 1, 4, steps)).toEqual({ status: "missing", step: 4 });
    expect(upgradeTables(tables, Number.NaN, 3, steps)).toEqual({ status: "missing", step: 1 });
    expect(tables.events).toEqual([]);
  });
});
