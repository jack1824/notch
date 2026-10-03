"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { addCalendarEntry as add, removeCalendarEntry as remove, updateCalendarEntry as update } from "@/lib/store/edits-calendar";
import { editAsStudent as edit } from "@/lib/store/student";

// Coming up's dates on Today (round 3, M8): add, edit and remove the student's calendar
// entries. Checked with zod, saved through the pure edits in src/lib/store/edits-calendar.ts.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Entry = z.object({
  title: z.string().max(400),
  kind: z.enum(["personal", "industry"]),
  /** "YYYY-MM-DD", or null (industry only) for "[date]". */
  date: z.string().max(20).nullable(),
});

const Id = z.string().min(1).max(64);

/** "Add a date". Returns the new entry's id. */
export async function addCalendarEntry(input: z.input<typeof Entry>): Promise<ActionResult<{ id: string }>> {
  const data = Entry.safeParse(input);
  if (!data.success) return INVALID;
  return edit((t, owner, ctx) => ({ id: add(t, owner, data.data, ctx).id }));
}

/** "Edit date". */
export async function updateCalendarEntry(entryId: string, input: z.input<typeof Entry>): Promise<ActionResult> {
  const data = z.object({ entryId: Id, entry: Entry }).safeParse({ entryId, entry: input });
  if (!data.success) return INVALID;
  return edit((t, owner) => {
    update(t, owner, data.data.entryId, data.data.entry);
    return null;
  });
}

/** "Remove date". */
export async function removeCalendarEntry(entryId: string): Promise<ActionResult> {
  const data = Id.safeParse(entryId);
  if (!data.success) return INVALID;
  return edit((t, owner) => {
    remove(t, owner, data.data);
    return null;
  });
}
