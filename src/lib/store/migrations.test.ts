import { describe, expect, it } from "vitest";
import { MIGRATIONS, upgradeTables } from "./migrations";
import { buildSeed, SEED_VERSION } from "./seed";

// Every version the seed has had leads to this one, and each step keeps what is there.

describe("MIGRATIONS", () => {
  it("has a step for every version after the first", () => {
    for (let version = 2; version <= SEED_VERSION; version++) expect(MIGRATIONS[version]).toBeTypeOf("function");
  });

  it("2: gives items without alt_text an empty one and keeps those that have one", () => {
    const tables = buildSeed();
    const described = tables.items.find((item) => item.alt_text !== null)!;
    for (const item of tables.items) if (item !== described) delete (item as Partial<typeof item>).alt_text;
    MIGRATIONS[2](tables);
    expect(tables.items.filter((item) => item !== described).every((item) => item.alt_text === null)).toBe(true);
    expect(described.alt_text).toBeTruthy();
  });
});

describe("upgradeTables", () => {
  const steps = {
    2: (t: ReturnType<typeof buildSeed>) => void t.events.push({ id: "two" } as never),
    3: (t: ReturnType<typeof buildSeed>) => void t.events.push({ id: "three" } as never),
  };

  it("runs the missing steps in order", () => {
    const tables = buildSeed();
    expect(upgradeTables(tables, 1, 3, steps)).toEqual({ status: "upgraded", version: 3 });
    expect(tables.events.map((event) => event.id)).toEqual(["two", "three"]);
  });

  it("leaves a store at this version or newer alone", () => {
    const tables = buildSeed();
    expect(upgradeTables(tables, 3, 3, steps)).toEqual({ status: "current" });
    expect(upgradeTables(tables, 4, 3, steps)).toEqual({ status: "current" });
    expect(tables.events).toEqual([]);
  });

  it("changes nothing when a step is missing", () => {
    const tables = buildSeed();
    expect(upgradeTables(tables, 1, 4, steps)).toEqual({ status: "missing", step: 4 });
    expect(upgradeTables(tables, Number.NaN, 3, steps)).toEqual({ status: "missing", step: 1 });
    expect(tables.events).toEqual([]);
  });
});
