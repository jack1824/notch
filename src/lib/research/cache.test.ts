import { describe, expect, it } from "vitest";
import { BUDGETS, memoryBudget, memoryCache, studioDay, takeFrom } from "./cache";

const DAY = 86_400_000;
const T = Date.parse("2026-10-03T10:00:00+05:30");

describe("memoryCache", () => {
  it("keeps a value for its days, then forgets it", async () => {
    let now = T;
    const cache = memoryCache(() => now);
    await cache.set("k", { a: 1 }, 7);
    expect(await cache.get("k")).toEqual({ a: 1 });
    now = T + 7 * DAY + 1;
    expect(await cache.get("k")).toBeUndefined();
    await cache.set("never", 1, 0);
    expect(await cache.get("never")).toBeUndefined();
  });
});

describe("budgets", () => {
  it("allow Tavily 30 searches an Asia/Kolkata day and 1,000 a month", async () => {
    expect(BUDGETS.tavily).toEqual({ day: 30, month: 1_000 });
    let now = T;
    const budget = memoryBudget(() => now);
    for (let i = 0; i < 30; i++) expect(await budget.take("tavily")).toBe(true);
    expect(await budget.take("tavily")).toBe(false);
    now = T + DAY;
    expect(await budget.take("tavily")).toBe(true);
    expect(await budget.left("tavily")).toBe(29);
  });

  it("stop at the month's 1,000 whatever the day", () => {
    const month = studioDay(T).slice(0, 7);
    const counts = { [`tavily:${month}`]: 1_000 };
    expect(takeFrom(counts, "tavily", T).ok).toBe(false);
  });

  it("count the day in India: 23:00 UTC on the 2nd is already the 3rd", () => {
    expect(studioDay(Date.parse("2026-10-02T23:00:00Z"))).toBe("2026-10-03");
  });

  it("keep only this month's counters", () => {
    const result = takeFrom({ "vam:2026-09-30": 5, "vam:2026-09": 5 }, "vam", T);
    expect(Object.keys(result.counts).sort()).toEqual(["vam:2026-10", "vam:2026-10-03"]);
  });
});
