import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSeed, SEED_VERSION } from "./seed";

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

/** The seed as a version 1 store wrote it: no alt_text, plus a row the student made. */
function versionOne() {
  const tables = buildSeed();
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

  it("starts again from the seed only when no step leads from the store, keeping a copy", async () => {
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

  it("upgrades a copy of the store on this machine, when there is one", async () => {
    const live = path.resolve(".data/notch.json");
    const exists = await readFile(live, "utf8").then(
      () => true,
      () => false,
    );
    if (!exists) return;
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
    expect(tables.projects).toEqual(before.tables.projects);
  });
});
