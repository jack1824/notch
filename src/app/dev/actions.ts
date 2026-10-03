"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { resetStore, writeTables } from "@/lib/store/db";
import { EditError, editContext } from "@/lib/store/edits";
import { clearEvents } from "@/lib/store/edits-events";
import { createStudent } from "@/lib/store/edits-profile";
import { PERSONA_COOKIE, PERSONA_COOKIE_MAX_AGE, SIGNED_OUT } from "@/lib/data/persona";
import { SAVE_FAILED } from "@/lib/saving";

// The /dev page's actions, development only like the page: "Reset data" throws away every
// change made in the Studio and starts the local store again from the seed (uploaded files
// stay on disk under .data/uploads; nothing refers to them any more); "Create a test student"
// adds an empty student any feature can be tried with (until M4 brings sign-up); "Clear
// recorded visits" empties the events table (every visit on this machine is a test visit
// until M4 deploys); "Sign out" marks this browser as nobody on this server, so the Studio
// sends it to onboarding, which treats it as someone new, until a student is chosen again.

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

/**
 * "Sign out": sets this server's persona cookie (NOTCH_INSTANCE names it) to SIGNED_OUT. Not
 * deleted: without a cookie the Studio would show the default student (read only), and a
 * signed-out browser should see nobody's Studio.
 */
export async function signOutStudent(): Promise<ActionResult> {
  devOnly("Signing out");
  (await cookies()).set(PERSONA_COOKIE, SIGNED_OUT, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: PERSONA_COOKIE_MAX_AGE,
  });
  revalidatePath("/", "layout");
  return { ok: true, value: null };
}
