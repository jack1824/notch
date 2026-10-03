import { cookies } from "next/headers";
import { isValidUsername } from "../constants";

// Who is signed in to the Studio until M4 brings accounts: any student in the store, chosen on
// /dev (a cookie holding their username). /dev lists every student and can create a test
// student; studentOf (src/lib/data/studio.ts) reads the cookie's username against the store,
// so any profile works, and nothing here knows the prototype's students.
//
// Two dev servers can run side by side, one per student (cookies are shared across ports on
// localhost): NOTCH_INSTANCE gives each server its own cookie ("notch-persona-fashion"), and
// NOTCH_DEFAULT_PERSONA the student it shows before anyone switches. Without a default (or
// when it names no student), the store's first student is shown.

export const PERSONA_COOKIE = process.env.NOTCH_INSTANCE
  ? `notch-persona-${process.env.NOTCH_INSTANCE.replace(/[^a-z0-9-]/gi, "")}`
  : "notch-persona";

/** A year, for the persona cookie's max-age. */
export const PERSONA_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** The username this server shows before anyone switches (NOTCH_DEFAULT_PERSONA), or null for the store's first student. */
export function instancePersona(): string | null {
  const chosen = process.env.NOTCH_DEFAULT_PERSONA?.trim().toLowerCase();
  return chosen && isValidUsername(chosen) ? chosen : null;
}

/**
 * Whether a value can be a persona cookie: a well-formed username. Whether that student
 * exists is the store's to say (studentOf falls back to the instance's student).
 */
export function isPersonaUsername(value: string | null | undefined): value is string {
  return typeof value === "string" && isValidUsername(value);
}

/**
 * The signed-in student's username, as the cookie names them, else the instance's default;
 * "" when neither is set (studentOf then shows the store's first student). Outside a request
 * (tests, the build) it is the default.
 */
export async function currentStudentUsername(): Promise<string> {
  try {
    const chosen = (await cookies()).get(PERSONA_COOKIE)?.value;
    if (isPersonaUsername(chosen)) return chosen;
  } catch {
    // No request: the default below.
  }
  return instancePersona() ?? "";
}
