import "server-only";

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DAY_MS, leftIn, takeFrom, type Budget, type BudgetCounts, type ResearchCache } from "./cache";

// The file-backed research cache and budget for the local store (the research judge report §4):
// .data/research-cache/{sha256}.json, each with its cacheUntil, beside the store and never inside
// notch.json. Public search responses and page text only, plus the per-student plans (whose key
// carries the owner). Writes are atomic (a temporary file renamed into place). Later this
// becomes a server-only Supabase table, research_cache.

const ROOT = process.env.NOTCH_DATA_DIR ? path.resolve(process.env.NOTCH_DATA_DIR) : path.join(process.cwd(), ".data");
export const RESEARCH_CACHE_DIR = path.join(ROOT, "research-cache");
const BUDGET_FILE = path.join(RESEARCH_CACHE_DIR, "budget.json");

let tempCount = 0;

async function writeAtomic(file: string, text: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.${tempCount++}.tmp`;
  await writeFile(temp, text, "utf8");
  await rename(temp, file);
}

function fileFor(dir: string, key: string): string {
  return path.join(dir, `${createHash("sha256").update(key).digest("hex")}.json`);
}

/** Removes expired entries now and then (about one write in 50), so the folder never grows for good. */
async function prune(dir: string, now: number): Promise<void> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!/^[0-9a-f]{64}\.json$/.test(name)) continue;
    const file = path.join(dir, name);
    try {
      const entry = JSON.parse(await readFile(file, "utf8")) as { until?: number };
      if (typeof entry.until !== "number" || entry.until <= now) await unlink(file);
    } catch {
      await unlink(file).catch(() => undefined);
    }
  }
}

export function fileCache(dir: string = RESEARCH_CACHE_DIR, now: () => number = Date.now): ResearchCache {
  return {
    async get(key) {
      try {
        const entry = JSON.parse(await readFile(fileFor(dir, key), "utf8")) as { until: number; value: unknown };
        return entry.until > now() ? entry.value : undefined;
      } catch {
        return undefined;
      }
    },
    async set(key, value, days) {
      if (days <= 0) return;
      try {
        await writeAtomic(fileFor(dir, key), JSON.stringify({ until: now() + days * DAY_MS, value }));
        if (Math.random() < 0.02) await prune(dir, now());
      } catch (error) {
        console.error("research cache write failed", error);
      }
    },
  };
}

// The budget counters: one small file, changed one call at a time in this process.
let queue: Promise<unknown> = Promise.resolve();

async function readCounts(file: string): Promise<BudgetCounts> {
  try {
    const value = JSON.parse(await readFile(file, "utf8")) as unknown;
    return value && typeof value === "object" ? (value as BudgetCounts) : {};
  } catch {
    return {};
  }
}

export function fileBudget(file: string = BUDGET_FILE, now: () => number = Date.now): Budget {
  return {
    take(key) {
      const run = queue.then(async () => {
        const result = takeFrom(await readCounts(file), key, now());
        if (result.ok) await writeAtomic(file, JSON.stringify(result.counts));
        return result.ok;
      });
      queue = run.catch(() => undefined);
      return run;
    },
    async left(key) {
      return leftIn(await readCounts(file), key, now());
    },
  };
}
