import "server-only";

import { copyFile, mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { withFileLock } from "./lock";
import { upgradeTables } from "./migrations";
import { buildSeed, SEED_VERSION } from "./seed";
import type { Tables } from "./tables";

// The local store: the prototype's backend until Supabase (docs/BUILD_PLAN.md, L0). Every
// table lives in one JSON file, .data/notch.json, and uploaded files in .data/uploads. Both
// are gitignored and belong to whoever runs the app on their own machine. The file starts
// from a seed (the mock data). When the code moves to a newer seed version, a file written
// by older code is upgraded in place by the steps in ./migrations.ts, so the student's rows
// survive. A versioned file whose step is missing (SEED_VERSION raised before its step was
// written, as a dev server reloading mid-edit sees it) is never replaced: reads fail with
// StoreVersionError and the file stays as it is until the step exists. Only a file without a
// version, which predates migrations, is started again from the seed, and a copy of it is
// kept beside it first.
//
// Reads are cached by the file's modification time. Writes are serialized through a queue,
// applied to a fresh copy and written atomically (a temporary file renamed into place), so
// an interrupted write never leaves a half-written store.

// NOTCH_DATA_DIR moves the store (the tests use a temporary folder).
// Absolute, so uploadPath's check that a file is inside the uploads folder holds.
const ROOT = process.env.NOTCH_DATA_DIR
  ? path.resolve(process.env.NOTCH_DATA_DIR)
  : path.join(process.cwd(), ".data");
const FILE = path.join(ROOT, "notch.json");
const LOCK = `${FILE}.lock`;
const UPLOADS = path.join(ROOT, "uploads");
/** Published pictures' copies, {owner_id}/{project_id}/{file} (the `portfolio` bucket from M4). */
const PORTFOLIO = path.join(ROOT, "portfolio");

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

let upgrading: Promise<StoreFile> | null = null;

/** A versioned store the code cannot upgrade yet: left untouched, and every read fails until the step exists. */
export class StoreVersionError extends Error {
  constructor(
    readonly version: number,
    readonly step: number,
  ) {
    super(
      `The local store is at version ${version} and no migration leads to version ${step} (SEED_VERSION is ${SEED_VERSION}). ` +
        `Add step ${step} to src/lib/store/migrations.ts; the store was left as it is.`,
    );
    this.name = "StoreVersionError";
  }
}

/**
 * Brings a file written by older code up to SEED_VERSION and writes it back, once however
 * many requests read it at the same time (they all wait for the one upgrade, so no write
 * lands on the old file). A versioned file without a step to upgrade it is left as it is and
 * the read fails (StoreVersionError); only a file without a version is kept as
 * notch.v0.{time}.json and started again from the seed.
 */
function upgrade(data: StoreFile): Promise<StoreFile> {
  upgrading ??= (async () => {
    const result = upgradeTables(data.tables, data.version, SEED_VERSION);
    if (result.status === "missing" && Number.isInteger(data.version)) {
      const error = new StoreVersionError(data.version, result.step);
      console.error(error.message);
      throw error;
    }
    if (result.status === "missing") {
      const copy = path.join(ROOT, `notch.v0.${Date.now()}.json`);
      await copyFile(FILE, copy);
      console.warn(
        `The local store is at version ${data.version} and no migration leads to version ${result.step}. ` +
          `Started again from the seed; the old store is kept at ${copy}.`,
      );
      return reseed();
    }
    const upgraded: StoreFile = { version: SEED_VERSION, tables: data.tables };
    await writeFileAtomic(upgraded);
    return upgraded;
  })().finally(() => {
    upgrading = null;
  });
  return upgrading;
}

async function load(): Promise<StoreFile> {
  let mtimeMs: number;
  try {
    ({ mtimeMs } = await stat(FILE));
  } catch {
    return reseed();
  }
  if (cache && cache.mtimeMs === mtimeMs) return cache.data;
  const data = JSON.parse(await readFile(FILE, "utf8")) as StoreFile;
  // Older: upgrade it. Newer (written by newer code): read it as is.
  if (!(data.version >= SEED_VERSION)) return upgrade(data);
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
  // The file lock orders writes across processes (two dev servers on one store); the queue
  // orders them within this one.
  const run = queue.then(() =>
    withFileLock(LOCK, async () => {
      const current = await load();
      const draft: StoreFile = { version: current.version, tables: structuredClone(current.tables) };
      const result = await change(draft.tables);
      await writeFileAtomic(draft);
      return result;
    }),
  );
  queue = run.catch(() => undefined);
  return run;
}

/** Throws away every change and starts again from the seed (the /dev reset). The portfolio copies go too. */
export async function resetStore(): Promise<void> {
  const run = queue.then(() => withFileLock(LOCK, () => writeFileAtomic(seed())));
  // A failed reset must not fail the writes queued after it.
  queue = run.catch(() => undefined);
  await run;
  await rm(PORTFOLIO, { recursive: true, force: true }).catch(() => undefined);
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

// ---------------------------------------------------------------------------------------
// The local portfolio bucket (round 3, M6): a published project's pictures are copied to
// .data/portfolio/{owner_id}/{project_id}/{file} and public pages load them from there
// (/api/portfolio), never from the Studio's own files. src/lib/store/portfolio-files.ts keeps
// the copies in step with the published pages.
// ---------------------------------------------------------------------------------------

const SEGMENT = /^[A-Za-z0-9._-]{1,200}$/;

/** A path inside the portfolio folder; anything else (.., another folder) is refused. */
export function portfolioFilePath(ownerId: string, projectId: string, file?: string): string {
  const parts = file === undefined ? [ownerId, projectId] : [ownerId, projectId, file];
  if (!parts.every((part) => SEGMENT.test(part) && part !== "." && part !== "..")) throw new Error("Invalid portfolio path");
  const resolved = path.resolve(PORTFOLIO, ...parts);
  if (!resolved.startsWith(`${PORTFOLIO}${path.sep}`)) throw new Error("Invalid portfolio path");
  return resolved;
}

/** Copies an uploaded file into a project's portfolio folder, under its own file name. */
export async function copyToPortfolio(storagePath: string, ownerId: string, projectId: string): Promise<void> {
  const target = portfolioFilePath(ownerId, projectId, path.basename(storagePath));
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(uploadPath(storagePath), target);
}

/** The file names in a project's portfolio folder; [] when it has none. */
export async function listPortfolioFiles(ownerId: string, projectId: string): Promise<string[]> {
  try {
    return await readdir(portfolioFilePath(ownerId, projectId));
  } catch {
    return [];
  }
}

/** Removes one copy from a project's portfolio folder (nothing when it is not there). */
export async function removePortfolioFile(ownerId: string, projectId: string, file: string): Promise<void> {
  await rm(portfolioFilePath(ownerId, projectId, file), { force: true });
}

/** Removes a project's whole portfolio folder (unpublished or deleted). */
export async function removePortfolioFolder(ownerId: string, projectId: string): Promise<void> {
  await rm(portfolioFilePath(ownerId, projectId), { recursive: true, force: true });
}
