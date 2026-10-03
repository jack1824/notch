import { cookies, headers } from "next/headers";
import { isValidUsername } from "../constants";
import { readTables } from "../store/db";
import { EditError } from "../store/edits";

// Who is signed in to the Studio until M4 brings accounts: any student in the store, chosen on
// /dev (a cookie holding their username). /dev lists every student and can create a test
// student; studentOf (src/lib/data/studio.ts) reads the cookie's username against the store,
// so any profile works, and nothing here knows the prototype's students.
//
// Two dev servers can run side by side, one per student (cookies are shared across ports on
// localhost): NOTCH_INSTANCE gives each server its own cookie ("notch-persona-fashion"), and
// NOTCH_DEFAULT_PERSONA the student it shows before anyone switches. Without a default (or
// when it names no student), the store's first student is shown.
//
// That default is for looking only. A browser without the cookie (a fresh browser, a headless
// check) sees the default student's Studio read only: every server action that asks for the
// signed-in student refuses with SignedOutError until the browser signs in (the Studio's
// "Sign in as ..." notice, or /dev). "Sign out" on /dev sets the cookie to SIGNED_OUT, which
// names nobody: the Studio then sends the browser to onboarding (studioSession).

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

/** The persona cookie's value after "Sign out" on /dev: not a username, so it names nobody. */
export const SIGNED_OUT = "signed-out";

/** Why a save was refused for a browser nobody is signed in on. */
export const SIGN_IN_TO_SAVE = "Nothing was saved: nobody is signed in on this browser. Sign in from the Studio first.";

/** A server action ran for a browser nobody is signed in on; an EditError, so actions show its sentence. */
export class SignedOutError extends EditError {
  constructor() {
    super(SIGN_IN_TO_SAVE);
    this.name = "SignedOutError";
  }
}

/** The persona cookie as sent (any value, SIGNED_OUT included), or undefined without one or outside a request. */
export async function personaCookie(): Promise<string | undefined> {
  try {
    return (await cookies()).get(PERSONA_COOKIE)?.value;
  } catch {
    return undefined;
  }
}

/** The username the persona cookie names, or null: never the instance's default. */
export async function signedInUsername(): Promise<string | null> {
  const chosen = await personaCookie();
  return isPersonaUsername(chosen) ? chosen : null;
}

/** Whether this request runs a server action (Next sends its id in this header; a redirect after one drops it). */
async function inServerAction(): Promise<boolean> {
  try {
    return (await headers()).has("next-action");
  } catch {
    return false;
  }
}

/**
 * The signed-in student's username, as the cookie names them. For showing a page without the
 * cookie it is the instance's default, or "" when there is none (studentOf then shows the
 * store's first student); outside a request (tests, the build) it is the default too. Inside a
 * server action only a cookie naming a student in the store counts: anything else throws
 * SignedOutError, so a browser nobody signed in on can never change the default student.
 */
export async function currentStudentUsername(): Promise<string> {
  const chosen = await signedInUsername();
  if (!(await inServerAction())) return chosen ?? instancePersona() ?? "";
  if (!chosen || !(await readTables()).profiles.some((profile) => profile.username === chosen)) {
    throw new SignedOutError();
  }
  return chosen;
}
