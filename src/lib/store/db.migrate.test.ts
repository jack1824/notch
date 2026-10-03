import { readdirSync } from "node:fs";
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSeed, SEED_VERSION } from "./seed";
import { STEP_3_TABLES } from "./tables";

// A store written by older code is upgraded in place (./migrations.ts), never rebuilt from
// the seed while a step leads from it: the student's rows survive a new column. Each case
// gets its own folder and a fresh copy of db.ts (which reads NOTCH_DATA_DIR when loaded).

const dirs: string[] = [];

async function storeWith(file: unknown): Promise<{ dir: string; db: typeof import("./db") }> {
  const dir = await mkdtemp(path.join(tmpdir(), "notch-migrate-"));
  dirs.push(dir);
  await writeFile(path.join(dir, "notch.json"), JSON.stringify(file), "utf8");
  process.env.NOTCH_DATA_DIR = dir;
  vi.resetModules();
  const db = await import("./db");
  return { dir, db };
}

/** The seed's tables without what step 3 added: the toolkit tables and the items' research columns. */
function beforeStepThree() {
  const tables: Partial<ReturnType<typeof buildSeed>> = buildSeed();
  for (const name of STEP_3_TABLES) delete tables[name];
  const items = tables.items!.map((item) => {
    const old: Partial<typeof item> = { ...item };
    delete old.credit;
    delete old.licence;
    delete old.source_ref;
    return old;
  });
  return { ...tables, items };
}

/** The seed as a version 1 store wrote it: no alt_text, plus a row the student made. */
function versionOne() {
  const tables = beforeStepThree();
  const items = tables.items.map((item) => {
    const old: Partial<typeof item> = { ...item };
    delete old.alt_text;
    return old;
  });
  items.push({
    ...items[0],
    id: "student-upload",
    title: "Test laterite steps",
    storage_path: "owner/student-upload.webp",
    palette: [],
    tags: ["Someday"],
  });
  return { version: 1, tables: { ...tables, items } };
}

afterEach(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("upgrading the local store", () => {
  it("keeps a version 1 store's rows and gives every item alt_text", async () => {
    const old = versionOne();
    const { dir, db } = await storeWith(old);
    // Reads that arrive together share one upgrade.
    const [tables] = await Promise.all([db.readTables(), db.readTables(), db.readTables()]);
    expect(tables.items).toHaveLength(old.tables.items.length);
    const mine = tables.items.find((item) => item.id === "student-upload");
    expect(mine).toMatchObject({ title: "Test laterite steps", alt_text: null, tags: ["Someday"] });
    expect(tables.items.every((item) => item.alt_text === null)).toBe(true);

    const onDisk = JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8"));
    expect(onDisk.version).toBe(SEED_VERSION);
    expect(onDisk.tables.items.find((item: { id: string }) => item.id === "student-upload").alt_text).toBeNull();
    // Nothing was started again, so no copy was kept.
    expect((await readdir(dir)).filter((file) => file.startsWith("notch.v"))).toEqual([]);
  });

  it("keeps a version 2 store's rows and adds the step 3 tables", async () => {
    const old = { version: 2, tables: beforeStepThree() };
    old.tables.items.push({ ...old.tables.items[0], id: "student-link", title: "My saved page", storage_path: null });
    const { dir, db } = await storeWith(old);
    const tables = await db.readTables();
    expect(tables.items.map((item) => item.id)).toEqual(old.tables.items.map((item) => item.id));
    expect(tables.items.find((item) => item.id === "student-link")).toMatchObject({ title: "My saved page", credit: null, source_ref: null });
    for (const name of STEP_3_TABLES) expect(Array.isArray(tables[name]), name).toBe(true);
    expect(tables.craft_sources.length).toBe(89);
    expect(tables.repeats.length).toBe(1);
    const onDisk = JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8"));
    expect(onDisk.version).toBe(SEED_VERSION);
    expect(onDisk.tables.research_runs).toEqual([]);
  });

  it("writes on top of the upgraded store", async () => {
    const { db } = await storeWith(versionOne());
    await db.writeTables((tables) => {
      tables.items.find((item) => item.id === "student-upload")!.alt_text = "Steps of a laterite house";
    });
    const tables = await db.readTables();
    expect(tables.items.find((item) => item.id === "student-upload")?.alt_text).toBe("Steps of a laterite house");
    expect(tables.items).toHaveLength(versionOne().tables.items.length);
  });

  it("reads a store written by newer code as it is", async () => {
    const newer = { version: SEED_VERSION + 1, tables: { ...buildSeed(), items: [] } };
    const { dir, db } = await storeWith(newer);
    expect((await db.readTables()).items).toEqual([]);
    expect(JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8")).version).toBe(SEED_VERSION + 1);
  });

  it("never replaces a versioned store whose step is missing, and upgrades it once the step exists", async () => {
    // SEED_VERSION raised before step 3 was written: the dev server reads the store in between.
    const old = { version: 2, tables: beforeStepThree() };
    old.tables.items.push({ ...old.tables.items[0], id: "student-link", title: "My saved page", storage_path: null });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.doMock("./migrations", async (importOriginal) => {
      const actual = await importOriginal<typeof import("./migrations")>();
      const withoutThree = { 2: actual.MIGRATIONS[2] };
      return { ...actual, MIGRATIONS: withoutThree, upgradeTables: (t: never, from: number, to: number) => actual.upgradeTables(t, from, to, withoutThree) };
    });
    const { dir, db } = await storeWith(old);
    const file = path.join(dir, "notch.json");
    const before = await readFile(file, "utf8");
    await expect(db.readTables()).rejects.toThrow(/version 2 and no migration leads to version 3/);
    await expect(db.readTables()).rejects.toBeInstanceOf(db.StoreVersionError);
    await expect(db.writeTables(() => undefined)).rejects.toThrow(/left as it is/);
    // Untouched: the same bytes, no copy, nothing reseeded.
    expect(await readFile(file, "utf8")).toBe(before);
    expect((await readdir(dir)).filter((name) => name !== "notch.json")).toEqual([]);
    expect(error).toHaveBeenCalled();
    error.mockRestore();

    // The step lands (the module reloads): the same store upgrades, keeping the student's rows.
    vi.doUnmock("./migrations");
    vi.resetModules();
    const fixed = await import("./db");
    const tables = await fixed.readTables();
    expect(tables.items.find((item) => item.id === "student-link")).toMatchObject({ title: "My saved page", credit: null });
    expect(JSON.parse(await readFile(file, "utf8")).version).toBe(SEED_VERSION);
  });

  it("starts again from the seed only when the store has no version, keeping a copy", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { dir, db } = await storeWith({ tables: { ...buildSeed(), items: [] } });
    const tables = await db.readTables();
    expect(tables.items.length).toBe(buildSeed().items.length);
    const copies = (await readdir(dir)).filter((file) => file.startsWith("notch.v"));
    expect(copies).toHaveLength(1);
    expect(JSON.parse(await readFile(path.join(dir, copies[0]), "utf8")).tables.items).toEqual([]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  // The store on this machine, and any copy db.ts kept of an older version of it
  // (.data/notch.v2.*.json): read only, each copied into a temporary folder first.
  const machineStores = (() => {
    const folder = path.resolve(".data");
    let names: string[] = [];
    try {
      names = readdirSync(folder).filter((name) => name === "notch.json" || /^notch\.v\d+\.\d+\.json$/.test(name));
    } catch {
      // No store on this machine (a fresh checkout, CI).
    }
    return names.map((name) => path.join(folder, name));
  })();

  it.each(machineStores.length > 0 ? machineStores : [null])("upgrades a copy of the store on this machine: %s", async (live) => {
    if (live === null) return;
    const dir = await mkdtemp(path.join(tmpdir(), "notch-live-"));
    dirs.push(dir);
    await copyFile(live, path.join(dir, "notch.json"));
    const before = JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8"));
    process.env.NOTCH_DATA_DIR = dir;
    vi.resetModules();
    const db = await import("./db");
    const tables = await db.readTables();
    expect(tables.items.map((item) => item.id)).toEqual(before.tables.items.map((item: { id: string }) => item.id));
    expect(tables.items.every((item) => item.alt_text !== undefined)).toBe(true);
    // Every row the student has is kept as it was; rows only gain the new, empty columns
    // (steps 2 to 5), step 5 retires the two demo assets without a file and adds the
    // prototype students' sample visits after the events there were.
    const DEFAULTS: Partial<Record<keyof typeof tables, object>> = {
      items: { alt_text: null, credit: null, licence: null, source_ref: null, cutout_path: null },
      fittings: { measured: {} },
      project_stages: { assistant_notes: [] },
      ai_actions: { tokens_in_raw: null },
      print_exports: { source_kind: "item" },
      craft_docs: { added_to_portfolio: false },
      colorways: { name: null },
      samples: { title: null },
      events: { stage_ms: null },
    };
    const PAPERS = ["karuppur-ijtk", "kovai-ijtk", "ajrakh-tsa-dua"];
    for (const name of Object.keys(before.tables) as (keyof typeof tables)[]) {
      const old = (before.tables[name] ?? []) as Record<string, unknown>[];
      let rows = tables[name] as unknown as Record<string, unknown>[];
      if (name === "events") rows = rows.slice(0, old.length);
      const expected = old
        .filter((row) => name !== "generated_assets" || row.storage_path !== null || !/-0+70[12]$/.test(String(row.id)))
        .map((row) => ({ ...DEFAULTS[name], ...row, ...(name === "craft_sources" && PAPERS.includes(String(row.id)) ? { kind: "paper" } : {}) }));
      // A store from before step 3 had no toolkit tables: step 3 brings the demo rows in.
      if (!before.tables[name]) continue;
      expect(rows, name).toEqual(expected);
    }
    for (const name of STEP_3_TABLES) expect(Array.isArray(tables[name]), name).toBe(true);
    expect(JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8")).version).toBe(SEED_VERSION);
    // Upgraded in place, never started again: no copy was kept.
    expect((await readdir(dir)).filter((name) => name.startsWith("notch.v"))).toEqual([]);
  });
});
