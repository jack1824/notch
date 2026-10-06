import "server-only";

import { cookies } from "next/headers";
import { isPersonaUsername, PERSONA_COOKIE } from "@/lib/data/persona";
import { isDemoPersona } from "@/lib/demo";
import type { Tables } from "@/lib/store/tables";
import type { Profile } from "@/lib/types";

// Who onboarding is for (until M4 brings accounts): the student this server's persona cookie
// names, when that student is in the store. Unlike the Studio, onboarding never falls back to
// the server's default student: a visitor without the cookie is someone new, and onboarding
// makes them a student of their own. So is a browser looking around the demo (/demo/enter):
// "Start your portfolio" from there makes a new student, never edits the shared demo student.

/** The signed-in student, or null for a visitor nobody has signed in as. */
export async function signedInStudent(t: Tables): Promise<Profile | null> {
  const username = (await cookies()).get(PERSONA_COOKIE)?.value;
  if (!isPersonaUsername(username) || isDemoPersona(username)) return null;
  return t.profiles.find((profile) => profile.username === username) ?? null;
}
