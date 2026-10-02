import { cookies } from "next/headers";

// Who is signed in to the Studio until M4 brings accounts: a development persona chosen on
// /dev (a cookie), so the prototype can show a Textile Design and a Fashion Design student
// (docs/mockups/README-v2.md).
//
// Two dev servers can run side by side, one per student (cookies are shared across ports on
// localhost): NOTCH_INSTANCE gives each server its own cookie ("notch-persona-fashion"), and
// NOTCH_DEFAULT_PERSONA the student it shows before anyone switches. Without them, one cookie
// and Aditi Rao by default.

export const PERSONA_COOKIE = process.env.NOTCH_INSTANCE
  ? `notch-persona-${process.env.NOTCH_INSTANCE.replace(/[^a-z0-9-]/gi, "")}`
  : "notch-persona";

export const PERSONAS = [
  { username: "aditirao", name: "Aditi Rao", discipline: "textile_design" },
  { username: "kabirmenon", name: "Kabir Menon", discipline: "fashion_design" },
] as const;

/** The prototype's first student: the seed's demo analytics are hers (until M8's real events). */
export const DEFAULT_PERSONA = "aditirao";

/** The student this server shows before anyone switches. */
export function instancePersona(): string {
  const chosen = process.env.NOTCH_DEFAULT_PERSONA;
  return isPersona(chosen) ? chosen : DEFAULT_PERSONA;
}

export function isPersona(username: string | undefined): username is (typeof PERSONAS)[number]["username"] {
  return PERSONAS.some((persona) => persona.username === username);
}

/** The signed-in student's username. Outside a request (tests, the build) it is the default. */
export async function currentStudentUsername(): Promise<string> {
  try {
    const chosen = (await cookies()).get(PERSONA_COOKIE)?.value;
    return isPersona(chosen) ? chosen : instancePersona();
  } catch {
    return instancePersona();
  }
}
