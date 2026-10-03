"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { resetStore, writeTables } from "@/lib/store/db";
import { EditError, editContext } from "@/lib/store/edits";
import { clearEvents } from "@/lib/store/edits-events";
import { createStudent } from "@/lib/store/edits-profile";
import { SAVE_FAILED } from "@/lib/saving";

// The /dev page's actions, development only like the page: "Reset data" throws away every
// change made in the Studio and starts the local store again from the seed (uploaded files
// stay on disk under .data/uploads; nothing refers to them any more); "Create a test student"
// adds an empty student any feature can be tried with (until M4 brings sign-up); "Clear
// recorded visits" empties the events table (every visit on this machine is a test visit
// until M4 deploys).

function devOnly(what: string): void {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    throw new Error(`${what} is only available in development.`);
  }
}

export async function resetData(): Promise<void> {
  devOnly("Reset data");
  await resetStore();
  revalidatePath("/", "layout");
}

const NewStudent = z.object({ fullName: z.string().max(200), discipline: z.string().max(40) });

/** "Create a test student": returns the new student's username, for the switch link. */
export async function createTestStudent(input: z.input<typeof NewStudent>): Promise<ActionResult<{ username: string }>> {
  devOnly("Creating a test student");
  const data = NewStudent.safeParse(input);
  if (!data.success) return { ok: false, error: "Something in that change was not valid." };
  const ctx = editContext();
  try {
    const profile = await writeTables((t) => createStudent(t, { fullName: data.data.fullName, discipline: data.data.discipline }, ctx));
    revalidatePath("/dev");
    return { ok: true, value: { username: profile.username } };
  } catch (error) {
    if (error instanceof EditError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
}

/** "Clear recorded visits": every event goes; Front Row starts empty again. Returns how many there were. */
export async function clearVisits(): Promise<ActionResult<{ cleared: number }>> {
  devOnly("Clearing visits");
  try {
    const cleared = await writeTables((t) => clearEvents(t));
    revalidatePath("/", "layout");
    return { ok: true, value: { cleared } };
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
}
