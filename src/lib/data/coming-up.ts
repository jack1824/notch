import { studioDay } from "../analytics/periods";
import { shortDate } from "../dates";
import type { Tables } from "../store/tables";
import { workbenchHref } from "../studio-nav";
import type { CalendarEntryKind, DateString, Profile, UUID } from "../types";
import { studioSession } from "./session";

// "Coming up" on Today (docs/SCREENS.md §4, Studio.dc.html:103-112): the student's calendar
// entries and each active project's due date, from today on (Asia/Kolkata). Past rows stay in
// the store but are not shown. Entries are added, edited and removed with the calendar actions
// (src/app/studio/calendar-actions.ts); due dates are set in a project's details (Workbench).

export interface ComingUpView {
  /** The calendar entry's id, or "due-{projectId}" for a due date. */
  id: string;
  /** null for an unconfirmed industry date, shown as "[date]". */
  date: DateString | null;
  /** "Oct 14" or "[date]". */
  dateLabel: string;
  title: string;
  /** "personal" and "industry" rows are calendar entries (editable); "due" rows are project due dates. */
  kind: CalendarEntryKind | "due";
  /** The project a due date belongs to. */
  projectId?: UUID;
  /** Where a due row leads: the project on the Workbench. */
  href?: string;
}

export interface ComingUpListView {
  entries: ComingUpView[];
  /** How many rows in all (the screen shows the first five, then "Show N more"). */
  total: number;
}

const dueRow = (project: { id: UUID; title: string; due_date: DateString | null }): ComingUpView => ({
  id: `due-${project.id}`,
  date: project.due_date,
  dateLabel: shortDate(project.due_date as DateString),
  title: `${project.title} due`,
  kind: "due",
  projectId: project.id,
  href: workbenchHref(project.id),
});

/**
 * Calendar entries dated today or later, then undated industry ones last, plus active projects'
 * due dates from today. A due date on the same day as an entry is left out: the entry already
 * names the day (a project due on its jury day).
 */
export function comingUpView(t: Tables, owner: Profile, now: Date): ComingUpListView {
  const today = studioDay(now);
  const entries: ComingUpView[] = t.calendar_entries
    .filter((entry) => entry.owner_id === owner.id && (entry.date === null || entry.date >= today))
    .map((entry) => ({
      id: entry.id,
      date: entry.date,
      dateLabel: entry.date ? shortDate(entry.date) : "[date]",
      title: entry.title,
      kind: entry.kind,
    }));
  const taken = new Set(entries.map((entry) => entry.date));
  const due: ComingUpView[] = t.projects
    .filter((project) => project.owner_id === owner.id && project.status === "active")
    .filter((project) => project.due_date !== null && project.due_date >= today && !taken.has(project.due_date))
    .map(dueRow);
  const rows = [...entries, ...due].sort(byDate);
  return { entries: rows, total: rows.length };
}

function byDate(a: ComingUpView, b: ComingUpView): number {
  if (a.date && b.date) return a.date.localeCompare(b.date) || a.title.localeCompare(b.title);
  return a.date ? -1 : b.date ? 1 : a.title.localeCompare(b.title);
}

export interface CalendarRowView extends ComingUpView {
  /** "Wed, Oct 14", or "[date]". */
  dayLabel: string;
  /** "Today", "Tomorrow", "In 11 days", "3 weeks ago"; "" without a date. */
  relative: string;
}

export interface CalendarMonthView {
  /** "2026-10" */
  key: string;
  /** "October 2026" */
  label: string;
  rows: CalendarRowView[];
}

/** The Calendar page (/studio/calendar): every date the student keeps, in months. */
export interface CalendarView {
  /** Today on, by month: calendar entries and active projects' due dates. */
  months: CalendarMonthView[];
  /** Industry dates without a confirmed day ("[date]"). */
  unconfirmed: CalendarRowView[];
  /** Calendar entries before today, newest first: kept until removed, never on Today. */
  past: CalendarRowView[];
  /** How many calendar entries the student has, past ones included (due dates not counted). */
  entryCount: number;
}

const DAY_LABEL = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const MONTH_LABEL = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** "Today", "Tomorrow", "Yesterday", "In 5 days", "In 3 weeks", "2 months ago". */
export function relativeDay(date: DateString, today: DateString): string {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  const span = Math.abs(days);
  const [n, unit] = span < 14 ? [span, "day"] : span < 61 ? [Math.round(span / 7), "week"] : [Math.round(span / 30.44), "month"];
  const amount = `${n} ${unit}${n === 1 ? "" : "s"}`;
  return days > 0 ? `In ${amount}` : `${amount} ago`;
}

function calendarRow(row: ComingUpView, today: DateString): CalendarRowView {
  return row.date
    ? { ...row, dayLabel: DAY_LABEL.format(new Date(`${row.date}T00:00:00Z`)), relative: relativeDay(row.date, today) }
    : { ...row, dayLabel: "[date]", relative: "" };
}

export function calendarView(t: Tables, owner: Profile, now: Date): CalendarView {
  const today = studioDay(now);
  const own = t.calendar_entries.filter((entry) => entry.owner_id === owner.id);
  const upcoming = comingUpView(t, owner, now).entries.map((row) => calendarRow(row, today));
  const months: CalendarMonthView[] = [];
  for (const row of upcoming.filter((candidate) => candidate.date)) {
    const key = (row.date as DateString).slice(0, 7);
    let month = months.at(-1);
    if (!month || month.key !== key) {
      month = { key, label: MONTH_LABEL.format(new Date(`${key}-01T00:00:00Z`)), rows: [] };
      months.push(month);
    }
    month.rows.push(row);
  }
  const past = own
    .filter((entry) => entry.date !== null && entry.date < today)
    .map((entry) => calendarRow({ id: entry.id, date: entry.date, dateLabel: shortDate(entry.date as DateString), title: entry.title, kind: entry.kind }, today))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.title.localeCompare(b.title));
  return {
    months,
    unconfirmed: upcoming.filter((row) => !row.date),
    past,
    entryCount: own.length,
  };
}

export async function getCalendar(): Promise<CalendarView> {
  const { t, owner } = await studioSession();
  return calendarView(t, owner, new Date());
}
