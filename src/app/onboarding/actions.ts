"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CHOICE_MISSING, NAME_MISSING } from "@/components/onboarding/choices";
import type { ActionResult } from "@/app/studio/actions";
import { personaCookie, PERSONA_COOKIE, PERSONA_COOKIE_MAX_AGE } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/session";
import { disciplineOf } from "@/lib/disciplines";
import { SAVE_FAILED } from "@/lib/saving";
import { readTables, writeTables } from "@/lib/store/db";
import { EditError, editContext } from "@/lib/store/edits";
import { createStudent, PROFILE_LIMITS, setDiscipline } from "@/lib/store/edits-profile";
import { editAsStudent } from "@/lib/store/student";
import { signedInStudent } from "./signed-in";

// Onboarding's Continue (docs/SCREENS.md §12, "Discipline step"; round 3, N1).
//
// A signed-in student (this server's persona cookie names one in the store) gets the chosen
// branch saved to their profile, the same edit as Settings: the Studio opens with that
// branch's tools and new projects start with its stages; projects already started keep
// theirs. A visitor nobody has signed in as (or one who chose "Start as someone new") becomes
// a new, empty student with the name they gave and the chosen branch, and is signed in as
// them. Either way the Studio opens. M4 replaces the cookie with the account that signed up.

export interface DisciplineStepState {
  /** Why nothing was saved, shown on the step it belongs to; null until Continue fails. */
  error: string | null;
  /** The step the error belongs to: the name step when a name is needed. */
  step?: "name" | "branch";
}

export async function chooseDiscipline(
  _previous: DisciplineStepState,
  formData: FormData,
): Promise<DisciplineStepState> {
  const key = formData.get("discipline");
  const discipline = typeof key === "string" ? disciplineOf(key) : undefined;
  if (!discipline?.available) return { error: CHOICE_MISSING, step: "branch" };

  const startNew = formData.get("mode") === "new";
  if (!startNew) {
    const student = await signedInStudent(await readTables());
    // The cookie ran out (or names nobody) since the page was shown: ask for a name instead.
    if (!student) return { error: NAME_MISSING, step: "name" };
    const result = await editAsStudent((t, owner) => setDiscipline(t, owner, discipline.key));
    if (!result.ok) return { error: result.error, step: "branch" };
    redirect("/studio");
  }

  const name = formData.get("fullName");
  const fullName = typeof name === "string" ? name.trim().slice(0, PROFILE_LIMITS.name * 2) : "";
  if (!fullName) return { error: NAME_MISSING, step: "name" };
  const ctx = editContext();
  let username: string;
  try {
    username = (await writeTables((t) => createStudent(t, { fullName, discipline: discipline.key }, ctx))).username;
  } catch (error) {
    if (error instanceof EditError) return { error: error.message, step: "name" };
    console.error(error);
    return { error: SAVE_FAILED, step: "branch" };
  }
  (await cookies()).set(PERSONA_COOKIE, username, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: PERSONA_COOKIE_MAX_AGE,
  });
  revalidatePath("/", "layout");
  redirect("/studio");
}

/**
 * The Studio's "Sign in as ..." (SignInNotice) for a browser without a persona cookie, which
 * sees the server's default student read only: signs it in as that student (studentOf with no
 * username: NOTCH_DEFAULT_PERSONA, else the store's first), so the Studio saves again. Refused
 * once the browser has a cookie: a signed-in browser stays who it is, and a signed-out one
 * chooses on /dev or starts someone new here. Until M4.
 */
export async function signInAsShownStudent(): Promise<ActionResult> {
  try {
    if ((await personaCookie()) !== undefined) {
      return { ok: false, error: "This browser already has a student. Reload the page to see who." };
    }
    const student = studentOf(await readTables(), "");
    (await cookies()).set(PERSONA_COOKIE, student.username, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      maxAge: PERSONA_COOKIE_MAX_AGE,
    });
  } catch (error) {
    console.error(error);
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/", "layout");
  return { ok: true, value: null };
}
