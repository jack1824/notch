import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// The first requests after the store file is missing (a fresh checkout, a reset by hand)
// arrive together: the Studio layout and its page both read the tables. They must seed the
// store once, not race each other's temporary file.

let dir: string;
let db: typeof import("./db");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-seed-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("./db");
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  delete process.env.NOTCH_DATA_DIR;
});

describe("readTables on a missing store", () => {
  it("seeds once when many reads arrive together", async () => {
    const all = await Promise.all(Array.from({ length: 8 }, () => db.readTables()));
    expect(all.every((tables) => tables.profiles.length > 0)).toBe(true);
    const files = await readdir(dir);
    expect(files).toContain("notch.json");
    expect(files.filter((file) => file.endsWith(".tmp"))).toEqual([]);
  });
});
