import { STUDIO_TIME_ZONE } from "../dates";

// The research agent's caches and source budgets (the research judge report §4), as interfaces
// with in-memory versions for tests; the server's file-backed versions are in ./cache-file.ts.
//
// L1 search responses are public data shared by every student: 7 days (the V&A's at most 28,
// YouTube's at most 30). L2 page text: 7 days. L3 plans are per student (their key carries the
// owner). Answers use runCapability's own cache on ai_actions.
//
// Budgets are daily counters for the capped sources: Tavily 30 a day and 1,000 a month (the
// user's call, 2026-10-03), YouTube 90, Openverse 180, the V&A 2,800 a day. A source over its
// budget reports skipped_budget and its link-out card stands in. Only real calls count: a
// cache hit never does.

export const DAY_MS = 86_400_000;

export interface ResearchCache {
  get(key: string): Promise<unknown | undefined>;
  set(key: string, value: unknown, days: number): Promise<void>;
}

/** A cache in memory, for tests and as a fallback. */
export function memoryCache(now: () => number = Date.now): ResearchCache & { size(): number } {
  const entries = new Map<string, { until: number; value: unknown }>();
  return {
    async get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.until <= now()) {
        entries.delete(key);
        return undefined;
      }
      return structuredClone(entry.value);
    },
    async set(key, value, days) {
      if (days <= 0) return;
      entries.set(key, { until: now() + days * DAY_MS, value: structuredClone(value) });
    },
    size: () => entries.size,
  };
}

export type BudgetKey = "tavily" | "youtube" | "openverse" | "vam";

/** Daily caps, and Tavily's monthly one. */
export const BUDGETS: Readonly<Record<BudgetKey, { day: number; month?: number }>> = {
  tavily: { day: 30, month: 1_000 },
  youtube: { day: 90 },
  openverse: { day: 180 },
  vam: { day: 2_800 },
};

export interface Budget {
  /** Takes one call from the budget; false (and nothing taken) when the day's or month's is used up. */
  take(key: BudgetKey): Promise<boolean>;
  /** Calls left today, for logs and tests. */
  left(key: BudgetKey): Promise<number>;
}

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** "2026-10-03": the Asia/Kolkata day of a time. */
export function studioDay(time: number): string {
  return DAY.format(new Date(time));
}

/** The counters a budget keeps: calls per key per day ("tavily:2026-10-03") and per month ("tavily:2026-10"). */
export type BudgetCounts = Record<string, number>;

/** Whether one more call fits, and the counts after taking it (pure, shared by both budgets). */
export function takeFrom(counts: BudgetCounts, key: BudgetKey, time: number): { ok: boolean; counts: BudgetCounts } {
  const day = studioDay(time);
  const month = day.slice(0, 7);
  const limits = BUDGETS[key];
  const dayKey = `${key}:${day}`;
  const monthKey = `${key}:${month}`;
  const usedToday = counts[dayKey] ?? 0;
  const usedMonth = counts[monthKey] ?? 0;
  if (usedToday >= limits.day || (limits.month !== undefined && usedMonth >= limits.month)) return { ok: false, counts };
  const next: BudgetCounts = {};
  // Keep only this month's counters: older ones are never read again.
  for (const [name, value] of Object.entries(counts)) if (name.includes(`:${month}`)) next[name] = value;
  next[dayKey] = usedToday + 1;
  next[monthKey] = usedMonth + 1;
  return { ok: true, counts: next };
}

export function leftIn(counts: BudgetCounts, key: BudgetKey, time: number): number {
  const day = studioDay(time);
  const limits = BUDGETS[key];
  const today = limits.day - (counts[`${key}:${day}`] ?? 0);
  const month = limits.month === undefined ? Number.POSITIVE_INFINITY : limits.month - (counts[`${key}:${day.slice(0, 7)}`] ?? 0);
  return Math.max(0, Math.min(today, month));
}

/** A budget in memory, for tests. */
export function memoryBudget(now: () => number = Date.now, start: BudgetCounts = {}): Budget & { counts(): BudgetCounts } {
  let counts = { ...start };
  return {
    async take(key) {
      const result = takeFrom(counts, key, now());
      counts = result.counts;
      return result.ok;
    },
    async left(key) {
      return leftIn(counts, key, now());
    },
    counts: () => ({ ...counts }),
  };
}
