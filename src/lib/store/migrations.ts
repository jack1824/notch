import type { Tables } from "./tables";

// How a store written by older code catches up with this one (docs/DATA_MODEL.md, "The local
// store"). The file records the seed version it was written at; each step below upgrades the
// tables from the version before it to its own version, in place, keeping every row the
// student made. db.ts applies the missing steps in order when it reads an older file and
// writes the result once. Pure, so the steps run in the tests on the seed.
//
// Add a step whenever SEED_VERSION goes up: the key is the version it produces. Rows written
// before a column existed get the column's default; never drop or reset what is there.

export type Migration = (tables: Tables) => void;

export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // M5: items gain alt_text (the description public pages read out for a picture).
  2: (tables) => {
    for (const item of tables.items) item.alt_text ??= null;
  },
};

export type Upgrade =
  /** Nothing to do: the file is at this version, or newer (written by newer code; read as is). */
  | { status: "current" }
  /** The tables were upgraded in place to `version`. */
  | { status: "upgraded"; version: number }
  /** A step between the file's version and this one is missing: the store cannot be kept. */
  | { status: "missing"; step: number };

/**
 * Upgrades tables written at `from` to `to`, in place, one step at a time. Checks that every
 * step exists before running any, so a missing step leaves the tables untouched.
 */
export function upgradeTables(
  tables: Tables,
  from: number,
  to: number,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
): Upgrade {
  // A file with no version predates versioning: no step leads from it.
  if (!Number.isInteger(from)) return { status: "missing", step: 1 };
  if (from >= to) return { status: "current" };
  for (let version = from + 1; version <= to; version++) {
    if (!migrations[version]) return { status: "missing", step: version };
  }
  for (let version = from + 1; version <= to; version++) migrations[version](tables);
  return { status: "upgraded", version: to };
}
