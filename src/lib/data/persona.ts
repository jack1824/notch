import { cookies } from "next/headers";

// Who is signed in to the Studio until M4 brings accounts: a development persona chosen on
// /dev (a cookie), so the prototype can show a Textile Design and a Fashion Design student
// (docs/mockups/README-v2.md). Aditi Rao by default.

export const PERSONA_COOKIE = "notch-persona";

export const PERSONAS = [
  { username: "aditirao", name: "Aditi Rao", discipline: "textile_design" },
  { username: "kabirmenon", name: "Kabir Menon", discipline: "fashion_design" },
] as const;

export const DEFAULT_PERSONA = "aditirao";

export function isPersona(username: string | undefined): username is (typeof PERSONAS)[number]["username"] {
  return PERSONAS.some((persona) => persona.username === username);
}

/** The signed-in student's username. Outside a request (tests, the build) it is the default. */
export async function currentStudentUsername(): Promise<string> {
  try {
    const chosen = (await cookies()).get(PERSONA_COOKIE)?.value;
    return isPersona(chosen) ? chosen : DEFAULT_PERSONA;
  } catch {
    return DEFAULT_PERSONA;
  }
}
