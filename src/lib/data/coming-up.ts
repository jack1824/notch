import { studioDay } from "../analytics/periods";
import { shortDate } from "../dates";
import type { Tables } from "../store/tables";
import { workbenchHref } from "../studio-nav";
import type { CalendarEntryKind, DateString, Profile, UUID } from "../types";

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
    .map((project) => ({
      id: `due-${project.id}`,
      date: project.due_date,
      dateLabel: shortDate(project.due_date as DateString),
      title: `${project.title} due`,
      kind: "due" as const,
      projectId: project.id,
      href: workbenchHref(project.id),
    }));
  const rows = [...entries, ...due].sort((a, b) => {
    if (a.date && b.date) return a.date.localeCompare(b.date) || a.title.localeCompare(b.title);
    return a.date ? -1 : b.date ? 1 : a.title.localeCompare(b.title);
  });
  return { entries: rows, total: rows.length };
}
