import { copyFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// Step 5 through db.ts, on a copy of this machine's store in a temporary folder (the backup
// taken before step 5 when there is one): the file is upgraded in place to version 5 (never
// started again from the seed), every row the student has is still there, and writing on top
// of it works. This ran before the dev servers first read the store at SEED_VERSION 5.

/** The store as it was before step 5 (the backup kept beside it), else the live one. */
const LIVE = [".data/notch.pre-step5.json", ".data/notch.json"].map((file) => path.resolve(file)).find((file) => existsSync(file)) ?? path.resolve(".data/notch.json");
const dirs: string[] = [];

afterEach(async () => {
  delete process.env.NOTCH_DATA_DIR;
  vi.doUnmock("./seed");
  vi.resetModules();
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("the local store at version 5", () => {
  it.runIf(existsSync(LIVE))("upgrades a copy of this machine's store in place and keeps every row", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "notch-step5-"));
    dirs.push(dir);
    await copyFile(LIVE, path.join(dir, "notch.json"));
    const before = JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8"));
    process.env.NOTCH_DATA_DIR = dir;
    vi.resetModules();
    vi.doMock("./seed", async (importOriginal) => ({ ...(await importOriginal<typeof import("./seed")>()), SEED_VERSION: Math.max(5, before.version) }));
    const db = await import("./db");
    const tables = await db.readTables();
    const onDisk = JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8"));
    expect(onDisk.version).toBe(Math.max(5, before.version));
    // Upgraded in place: no copy kept, nothing reseeded.
    expect((await readdir(dir)).filter((name) => name.startsWith("notch.v"))).toEqual([]);
    for (const name of Object.keys(before.tables)) {
      const ids = (rows: { id?: unknown; project_id?: unknown }[]) => rows.map((row) => row.id ?? row.project_id);
      if (name === "events") {
        expect(ids(tables.events).slice(0, before.tables.events.length), name).toEqual(ids(before.tables.events));
      } else if (name === "generated_assets") {
        const kept = before.tables.generated_assets.filter((asset: { id: string; storage_path: string | null }) => asset.storage_path !== null || !/-0+70[12]$/.test(asset.id));
        expect(ids(tables.generated_assets), name).toEqual(ids(kept));
      } else if (name !== "project_items") {
        expect(ids((tables as unknown as Record<string, { id?: unknown }[]>)[name]), name).toEqual(ids(before.tables[name]));
      } else {
        expect(tables.project_items).toEqual(before.tables.project_items);
      }
    }
    expect(tables.items.every((item) => item.cutout_path !== undefined)).toBe(true);
    expect(tables.project_stages.every((stage) => Array.isArray(stage.assistant_notes))).toBe(true);
    await db.writeTables((t) => {
      t.items[0].alt_text = "Checked after step 5";
    });
    expect((await db.readTables()).items[0].alt_text).toBe("Checked after step 5");
  });
});
