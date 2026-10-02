import "server-only";

import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildSeed, SEED_VERSION } from "./seed";
import type { Tables } from "./tables";

// The local store: the prototype's backend until Supabase (docs/BUILD_PLAN.md, L0). Every
// table lives in one JSON file, .data/notch.json, and uploaded files in .data/uploads. Both
// are gitignored and belong to whoever runs the app on their own machine. The file starts
// from a seed (the mock data) and is rebuilt from it when the seed's version changes.
//
// Reads are cached by the file's modification time. Writes are serialized through a queue,
// applied to a fresh copy and written atomically (a temporary file renamed into place), so
// an interrupted write never leaves a half-written store.

// NOTCH_DATA_DIR moves the store (the tests use a temporary folder).
// Absolute, so uploadPath's check that a file is inside the uploads folder holds.
const ROOT = path.resolve(process.env.NOTCH_DATA_DIR ?? ".data");
const FILE = path.join(ROOT, "notch.json");
const UPLOADS = path.join(ROOT, "uploads");

interface StoreFile {
  /** The seed version the file was built from. */
  version: number;
  tables: Tables;
}

function seed(): StoreFile {
  return { version: SEED_VERSION, tables: buildSeed() };
}

let cache: { mtimeMs: number; data: StoreFile } | null = null;

let tempCount = 0;

async function writeFileAtomic(data: StoreFile): Promise<void> {
  await mkdir(ROOT, { recursive: true });
  // Unique per write: two writes in the same millisecond must not share a temporary file.
  const temp = `${FILE}.${process.pid}.${Date.now()}.${tempCount++}.tmp`;
  await writeFile(temp, JSON.stringify(data), "utf8");
  await rename(temp, FILE);
  const { mtimeMs } = await stat(FILE);
  cache = { mtimeMs, data };
}

let seeding: Promise<StoreFile> | null = null;

/** Writes the seed as the store: once, however many requests find it missing at the same time. */
function reseed(): Promise<StoreFile> {
  seeding ??= (async () => {
    const fresh = seed();
    await writeFileAtomic(fresh);
    return fresh;
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}

async function load(): Promise<StoreFile> {
  let mtimeMs: number;
  try {
    ({ mtimeMs } = await stat(FILE));
  } catch {
    return reseed();
  }
  if (cache && cache.mtimeMs === mtimeMs && cache.data.version === SEED_VERSION) {
    return cache.data;
  }
  const data = JSON.parse(await readFile(FILE, "utf8")) as StoreFile;
  if (data.version !== SEED_VERSION) {
    // The seed changed shape (a new column, a new table): start again from it.
    return reseed();
  }
  cache = { mtimeMs, data };
  return data;
}

/** Every table, as stored now. Treat the result as read-only; change data with writeTables. */
export async function readTables(): Promise<Tables> {
  return (await load()).tables;
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Changes the store: `change` receives a copy of the tables to edit in place (or return a
 * value from). Writes run one at a time, in order.
 */
export function writeTables<T>(change: (tables: Tables) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const current = await load();
    const draft: StoreFile = { version: current.version, tables: structuredClone(current.tables) };
    const result = await change(draft.tables);
    await writeFileAtomic(draft);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Throws away every change and starts again from the seed (the /dev reset). */
export async function resetStore(): Promise<void> {
  const run = queue.then(() => writeFileAtomic(seed()));
  // A failed reset must not fail the writes queued after it.
  queue = run.catch(() => undefined);
  await run;
}

/** Where an item's file lives: storage_path is "{owner_id}/{item_id}.{ext}". */
export function uploadPath(storagePath: string): string {
  const resolved = path.resolve(UPLOADS, storagePath);
  if (!resolved.startsWith(`${UPLOADS}${path.sep}`)) throw new Error("Invalid storage path");
  return resolved;
}

/** Deletes an uploaded file nothing refers to (an upload whose item was not saved). */
export async function removeUpload(storagePath: string): Promise<void> {
  await unlink(uploadPath(storagePath));
}

/** Saves an uploaded file and returns its storage_path. */
export async function saveUpload(ownerId: string, itemId: string, extension: string, bytes: Uint8Array): Promise<string> {
  const storagePath = `${ownerId}/${itemId}.${extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin"}`;
  const file = uploadPath(storagePath);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return storagePath;
}
