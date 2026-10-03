import type { CalendarEntry, CalendarEntryKind, DateString, Profile, UUID } from "../types";
import { cleanDate } from "../dates";
import { EditError, type EditContext } from "./edits";
import type { Tables } from "./tables";

// "Coming up"'s dates (docs/SCREENS.md §4): the student's calendar entries, added, edited and
// removed from Today. Pure and owner-checked, like ./edits.ts. A personal date needs a day; an
// industry date may wait for one ("[date]").

export interface CalendarEntryInput {
  title: string;
  kind: CalendarEntryKind;
  /** "YYYY-MM-DD", or null for an industry date without a confirmed day. */
  date: DateString | null;
}

function checkedEntry(input: CalendarEntryInput): CalendarEntryInput {
  const title = input.title.trim().replace(/\s+/g, " ").slice(0, 120).trim();
  if (!title) throw new EditError("Say what the date is for.");
  if (input.kind !== "personal" && input.kind !== "industry") throw new EditError("Choose whose date it is.");
  if (input.date !== null && input.date !== "" && !cleanDate(input.date)) throw new EditError("That date is not valid.");
  const date = input.date ? cleanDate(input.date) : null;
  if (input.kind === "personal" && !date) throw new EditError("Choose a date.");
  return { title, kind: input.kind, date };
}

function ownEntry(t: Tables, owner: Profile, entryId: UUID): CalendarEntry {
  const entry = t.calendar_entries.find((candidate) => candidate.id === entryId && candidate.owner_id === owner.id);
  if (!entry) throw new EditError("That date is not in your calendar.");
  return entry;
}

export function addCalendarEntry(t: Tables, owner: Profile, input: CalendarEntryInput, ctx: EditContext): CalendarEntry {
  const entry: CalendarEntry = { id: ctx.newId(), owner_id: owner.id, ...checkedEntry(input) };
  t.calendar_entries.push(entry);
  return entry;
}

export function updateCalendarEntry(t: Tables, owner: Profile, entryId: UUID, input: CalendarEntryInput): CalendarEntry {
  const entry = ownEntry(t, owner, entryId);
  Object.assign(entry, checkedEntry(input));
  return entry;
}

export function removeCalendarEntry(t: Tables, owner: Profile, entryId: UUID): CalendarEntry {
  const entry = ownEntry(t, owner, entryId);
  t.calendar_entries.splice(t.calendar_entries.indexOf(entry), 1);
  return entry;
}
