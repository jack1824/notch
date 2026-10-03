import type { DateString } from "./types";

// Dates as the Studio mockups write them. Students are in India, so "now" is read in
// Asia/Kolkata unless a screen passes another zone; stored dates are plain calendar dates.

export const STUDIO_TIME_ZONE = "Asia/Kolkata";

/** "2026-10-14" → "Oct 14" (Studio.dc.html:108, :126). */
export function shortDate(date: DateString): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export type Greeting = "Good morning" | "Good afternoon" | "Good evening";

/**
 * The Today title's greeting (docs/SCREENS.md §4): morning from 5 to 11, afternoon from 12
 * to 16, evening otherwise, by the clock in `timeZone`.
 */
export function greetingFor(now: Date, timeZone: string = STUDIO_TIME_ZONE): Greeting {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(now),
  );
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The first word of a name: "Aditi Rao" → "Aditi". */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

/** "2026-10-14" when it is a real calendar day from 2000 to 2100, else null. */
export function cleanDate(value: string | null | undefined): DateString | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return year >= 2000 && year <= 2100 ? value : null;
}
