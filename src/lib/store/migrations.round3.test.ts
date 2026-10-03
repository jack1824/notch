import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ID, mockId, profiles as seedProfiles } from "../mock";
import { MIGRATIONS, PAPER_SOURCES, RETIRED_DEMO_ASSETS, upgradeToFive } from "./migrations";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// Store step 5 (round 3): the new columns with their empty defaults, the two demo assets gone,
// three sources made papers, and the prototype students' sample visits. Proven on the seed
// and, read only, on a copy of every store on this machine (.data/notch.json and the backups
// beside it), so the running servers only ever upgrade a store this has already upgraded.

const NOW = new Date("2026-10-03T12:00:00+05:30");
const SEASON_MS = 26 * 7 * 86_400_000;

/** A table's rows without the columns step 5 adds, to compare with the store before it. */
const STEP_5_COLUMNS: Partial<Record<keyof Tables, string[]>> = {
  events: ["stage_ms"],
  items: ["cutout_path"],
  ai_actions: ["tokens_in_raw"],
  fittings: ["measured"],
  print_exports: ["source_kind"],
  craft_docs: ["added_to_portfolio"],
  colorways: ["name"],
  samples: ["title"],
  project_stages: ["assistant_notes"],
};

function withoutNew(name: keyof Tables, rows: readonly object[]): object[] {
  const columns = STEP_5_COLUMNS[name] ?? [];
  return rows.map((row) => {
    const copy: Record<string, unknown> = { ...row };
    for (const column of columns) delete copy[column];
    return copy;
  });
}

/** The seed as a version 4 store holds it: none of step 5's columns, the demo assets, no visits. */
function versionFour(): Tables {
  const tables = buildSeed(NOW);
  tables.events = [];
  for (const [name, columns] of Object.entries(STEP_5_COLUMNS) as [keyof Tables, string[]][]) {
    if (name === "fittings") continue;
    for (const row of tables[name] as unknown as Record<string, unknown>[]) for (const column of columns) delete row[column];
  }
  tables.generated_assets.push(
    { id: mockId(701), owner_id: ID.aditi, project_id: ID.project.monsoon, kind: "motion_ad", status: "ready", storage_path: null, settings: {}, created_at: "2026-09-27T20:00:00+05:30" },
    { id: mockId(702), owner_id: ID.aditi, project_id: ID.project.monsoon, kind: "reel", status: "rendering", storage_path: null, settings: {}, created_at: "2026-09-29T21:30:00+05:30" },
  );
  for (const source of tables.craft_sources) if (PAPER_SOURCES.includes(source.id)) source.kind = "article";
  return tables;
}

/** Checks a store upgraded by step 5 against itself before: every row kept, new columns only. */
function expectKept(before: Tables, after: Tables): void {
  for (const name of Object.keys(before) as (keyof Tables)[]) {
    if (name === "events" || name === "generated_assets" || name === "craft_sources") continue;
    expect(withoutNew(name, after[name] as object[]), name).toEqual(withoutNew(name, before[name] as object[]));
  }
  // Only the two demo assets without a file leave; every other asset is kept as it was.
  const retired = (asset: Tables["generated_assets"][number]) => RETIRED_DEMO_ASSETS.includes(asset.id) && asset.storage_path === null;
  expect(after.generated_assets).toEqual(before.generated_assets.filter((asset) => !retired(asset)));
  // Sources: the same rows; only the three papers' kind changes.
  expect(after.craft_sources.map((source) => source.id)).toEqual(before.craft_sources.map((source) => source.id));
  for (const [index, source] of after.craft_sources.entries()) {
    const old = before.craft_sources[index];
    expect(source).toEqual(PAPER_SOURCES.includes(source.id) ? { ...old, kind: "paper" } : old);
  }
  // The events there were stay as they were (with stage_ms), first, in order.
  expect(withoutNew("events", after.events.slice(0, before.events.length))).toEqual(withoutNew("events", before.events));
}

/** Every new column holds a value of its kind on every row. */
function expectColumns(tables: Tables): void {
  for (const event of tables.events) expect(event.stage_ms === null || typeof event.stage_ms === "object").toBe(true);
  for (const item of tables.items) expect(item.cutout_path === null || typeof item.cutout_path === "string").toBe(true);
  for (const action of tables.ai_actions) expect(action.tokens_in_raw === null || typeof action.tokens_in_raw === "number").toBe(true);
  for (const fitting of tables.fittings) expect(typeof fitting.measured).toBe("object");
  for (const row of tables.print_exports) expect(["item", "project_pdf", "tech_pack_pdf"]).toContain(row.source_kind);
  for (const doc of tables.craft_docs) expect(typeof doc.added_to_portfolio).toBe("boolean");
  for (const colorway of tables.colorways) expect(colorway.name === null || typeof colorway.name === "string").toBe(true);
  for (const sample of tables.samples) expect(sample.title === null || typeof sample.title === "string").toBe(true);
  for (const stage of tables.project_stages) expect(Array.isArray(stage.assistant_notes)).toBe(true);
}

/** The sample visits: only the prototype students with a published project, inside the season, well formed. */
function expectSampleVisits(tables: Tables, added: Tables["events"]): void {
  const prototypes = new Set(seedProfiles.map((profile) => profile.id));
  const ids = tables.events.map((event) => event.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const event of added) {
    expect(prototypes.has(event.owner_id)).toBe(true);
    const at = Date.parse(event.created_at);
    expect(at).toBeLessThanOrEqual(NOW.getTime());
    expect(at).toBeGreaterThan(NOW.getTime() - SEASON_MS - 86_400_000);
    expect(["view", "pdf_download", "contact_click"]).toContain(event.type);
    expect(["anonymous", "student"]).toContain(event.viewer_kind);
    if (event.project_id !== null) {
      const project = tables.projects.find((candidate) => candidate.id === event.project_id);
      expect(project?.owner_id).toBe(event.owner_id);
      expect(project?.published_at).not.toBeNull();
    }
  }
}

describe("MIGRATIONS[5]", () => {
  it("adds the round 3 columns, retires the demo assets, makes the papers, and keeps every row", () => {
    const tables = versionFour();
    const before = structuredClone(tables);
    upgradeToFive(tables, NOW);
    expectKept(before, tables);
    expectColumns(tables);
    expect(tables.generated_assets.some((asset) => RETIRED_DEMO_ASSETS.includes(asset.id))).toBe(false);
    expect(tables.craft_sources.filter((source) => PAPER_SOURCES.includes(source.id)).map((source) => source.kind)).toEqual(["paper", "paper", "paper"]);
  });

  it("gives both prototype students sample visits, and the fresh seed the same shape", () => {
    const tables = versionFour();
    upgradeToFive(tables, NOW);
    expectSampleVisits(tables, tables.events);
    const owners = new Set(tables.events.map((event) => event.owner_id));
    expect(owners.has(ID.aditi)).toBe(true);
    expect(owners.has(mockId(102))).toBe(true);
    // Landings carry a source (Instagram, QR, LinkedIn, other sites, direct); later views carry none.
    const sources = new Set(tables.events.map((event) => event.source));
    for (const source of ["instagram", "qr", "linkedin", "other", "direct", null]) expect(sources.has(source as never)).toBe(true);
    // The seed is what step 5 makes of the seed.
    const seed = buildSeed(NOW);
    expect(seed.events).toEqual(tables.events);
    expect(seed.generated_assets).toEqual(tables.generated_assets);
    expect(Object.keys(seed.items[0]).sort()).toEqual(Object.keys(tables.items[0]).sort());
  });

  it("is idempotent: a second run changes nothing", () => {
    const tables = versionFour();
    upgradeToFive(tables, NOW);
    const once = structuredClone(tables);
    upgradeToFive(tables, new Date(NOW.getTime() + 86_400_000));
    expect(tables).toEqual(once);
    MIGRATIONS[5](tables);
    expect(tables).toEqual(once);
  });

  it("keeps a value already there, a student's own asset, and never gives a new student visits", () => {
    const tables = versionFour();
    tables.items[0].cutout_path = "x/y-cutout-1.png";
    tables.generated_assets.find((asset) => asset.id === mockId(701))!.storage_path = "x/701.mp4";
    tables.profiles.push({ ...tables.profiles[0], id: "new-student", username: "newstudent" });
    tables.projects.push({ ...tables.projects[0], id: "new-project", owner_id: "new-student", slug: "mine" });
    tables.events.push({ id: 7, owner_id: mockId(102), project_id: null, type: "view", source: "qr", viewer_kind: "anonymous", viewer_meta: null, duration_ms: null, created_at: NOW.toISOString() } as never);
    upgradeToFive(tables, NOW);
    expect(tables.items[0].cutout_path).toBe("x/y-cutout-1.png");
    expect(tables.generated_assets.some((asset) => asset.id === mockId(701))).toBe(true);
    expect(tables.events.some((event) => event.owner_id === "new-student")).toBe(false);
    // Kabir had a recorded visit already: no sample visits for him, and his visit is kept.
    expect(tables.events.filter((event) => event.owner_id === mockId(102))).toHaveLength(1);
    expect(tables.events[0]).toMatchObject({ id: 7, stage_ms: null });
    expect(Math.min(...tables.events.slice(1).map((event) => event.id))).toBeGreaterThan(7);
  });
});

// The stores on this machine, read only: the live one and the backups kept beside it.
const machineStores = (() => {
  const folder = path.resolve(".data");
  try {
    return readdirSync(folder)
      .filter((name) => /^notch(\.[a-z0-9-]+)*\.json$/.test(name))
      .map((name) => path.join(folder, name));
  } catch {
    return [];
  }
})();

describe.each(machineStores.length > 0 ? machineStores : [null])("step 5 on a copy of %s", (file) => {
  it("keeps every row and adds the columns", () => {
    if (file === null) return;
    const stored = JSON.parse(readFileSync(file, "utf8")) as { version: number; tables: Tables };
    if (!(stored.version >= 3)) return;
    const tables = structuredClone(stored.tables);
    // Steps 4 and 5, as db.ts would run them on this store.
    for (let version = stored.version + 1; version <= 5; version++) {
      if (version === 5) upgradeToFive(tables, NOW);
      else MIGRATIONS[version](tables);
    }
    const before = structuredClone(stored.tables);
    if (stored.version < 4) for (const fitting of before.fittings) fitting.measured ??= {};
    expectKept(before, tables);
    expectColumns(tables);
    expectSampleVisits(tables, tables.events.slice(before.events.length));
    for (const name of Object.keys(before) as (keyof Tables)[]) {
      if (name === "events" || name === "generated_assets") continue;
      expect((tables[name] as unknown[]).length, name).toBe((before[name] as unknown[]).length);
    }
    const again = structuredClone(tables);
    upgradeToFive(again, NOW);
    expect(again).toEqual(tables);
  });
});
