import { shortDate, STUDIO_TIME_ZONE } from "../dates";
import type { DateString, Timestamp } from "../types";

// The Front Row periods (docs/DATA_MODEL.md, "Front Row"): 7 days and 30 days as daily
// buckets, and the season, the last 26 weeks as weekly buckets starting on Monday, the last
// holding today. Days are calendar days in Asia/Kolkata. Pure: `now` is passed in.

export type FrontRowPeriod = "7d" | "30d" | "season";

export const FRONT_ROW_PERIODS: readonly FrontRowPeriod[] = ["7d", "30d", "season"];

export const SEASON_WEEKS = 26;

export interface PeriodWindow {
  period: FrontRowPeriod;
  /** The first day of each bucket, oldest first, as "YYYY-MM-DD" in Asia/Kolkata. */
  starts: DateString[];
  /** Days per bucket: 1 or 7. */
  days: number;
  /** The first day of the window. */
  first: DateString;
  /** Today, the window's last day. */
  last: DateString;
}

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** The Asia/Kolkata calendar day of a moment: "2026-10-03". */
export function studioDay(time: Date | Timestamp): DateString {
  return DAY.format(typeof time === "string" ? new Date(time) : time);
}

/** A calendar day `days` after (or before) another, as "YYYY-MM-DD". */
export function addDays(day: DateString, days: number): DateString {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 for Monday to 6 for Sunday. */
function weekdayOf(day: DateString): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** The buckets of a period ending on the day `now` falls on. */
export function windowOf(period: FrontRowPeriod, now: Date): PeriodWindow {
  const today = studioDay(now);
  if (period === "season") {
    const monday = addDays(today, -weekdayOf(today));
    const starts = Array.from({ length: SEASON_WEEKS }, (_, index) => addDays(monday, (index - SEASON_WEEKS + 1) * 7));
    return { period, starts, days: 7, first: starts[0], last: today };
  }
  const count = period === "7d" ? 7 : 30;
  const starts = Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));
  return { period, starts, days: 1, first: starts[0], last: today };
}

/** The bucket a moment falls in, or -1 outside the window. */
export function bucketIndex(createdAt: Timestamp, window: PeriodWindow): number {
  const at = Date.parse(createdAt);
  if (Number.isNaN(at)) return -1;
  const day = studioDay(new Date(at));
  if (day < window.first || day > window.last) return -1;
  const offset = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${window.first}T00:00:00Z`)) / 86_400_000);
  return Math.floor(offset / window.days);
}

/** "Oct 2" for a daily bucket, "Week of Sep 28" for a weekly one. */
export function bucketLabels(window: PeriodWindow): string[] {
  return window.starts.map((start) => (window.days === 1 ? shortDate(start) : `Week of ${shortDate(start)}`));
}

/** Whether a moment falls in the window. */
export function inWindow(createdAt: Timestamp, window: PeriodWindow): boolean {
  return bucketIndex(createdAt, window) >= 0;
}
