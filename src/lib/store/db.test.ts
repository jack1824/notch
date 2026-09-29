import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let dir: string;
let db: typeof import("./db");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-store-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("./db");
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
  delete process.env.NOTCH_DATA_DIR;
});

describe("local store", () => {
  it("starts from the seed and writes it to disk", async () => {
    const tables = await db.readTables();
    expect(tables.profiles.some((profile) => profile.username === "aditirao")).toBe(true);
    const onDisk = JSON.parse(await readFile(path.join(dir, "notch.json"), "utf8"));
    expect(onDisk.tables.projects.length).toBe(tables.projects.length);
  });

  it("applies writes in order and keeps them", async () => {
    const before = (await db.readTables()).calendar_entries.length;
    await Promise.all(
      [1, 2, 3].map((n) =>
        db.writeTables((tables) => {
          tables.calendar_entries.push({ id: `test-${n}`, owner_id: "x", date: null, title: `Entry ${n}`, kind: "personal" });
        }),
      ),
    );
    const after = await db.readTables();
    expect(after.calendar_entries.length).toBe(before + 3);
    expect(after.calendar_entries.slice(-3).map((entry) => entry.title)).toEqual(["Entry 1", "Entry 2", "Entry 3"]);
  });

  it("returns what the change returns and leaves the store alone when it throws", async () => {
    const count = await db.writeTables((tables) => tables.items.length);
    expect(count).toBeGreaterThan(0);
    await expect(
      db.writeTables(() => {
        throw new Error("nope");
      }),
    ).rejects.toThrow("nope");
    expect((await db.readTables()).items.length).toBe(count);
  });

  it("resets to the seed", async () => {
    await db.resetStore();
    expect((await db.readTables()).calendar_entries.some((entry) => entry.id.startsWith("test-"))).toBe(false);
  });

  it("keeps uploads inside the uploads folder", async () => {
    const storagePath = await db.saveUpload("owner", "item", "PNG", new Uint8Array([1, 2, 3]));
    expect(storagePath).toBe("owner/item.png");
    expect(() => db.uploadPath("../../etc/passwd")).toThrow();
  });
});
