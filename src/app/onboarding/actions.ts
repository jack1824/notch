"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CHOICE_MISSING } from "@/components/onboarding/choices";
import { PERSONA_COOKIE, PERSONAS } from "@/lib/data/persona";
import { disciplineOf } from "@/lib/disciplines";

// The discipline step's Continue (docs/SCREENS.md §12, "Discipline step"). Until M4 saves
// profiles.discipline, choosing a branch signs the Studio in as the development persona who
// studies it (src/lib/data/persona.ts), so the Studio switches to that branch's stages and
// tools. M4 replaces the cookie with an update of the student's own profile.

export interface DisciplineStepState {
  /** Why nothing was saved, shown under the choices; null until Continue fails. */
  error: string | null;
}

const YEAR = 60 * 60 * 24 * 365;

export async function chooseDiscipline(
  _previous: DisciplineStepState,
  formData: FormData,
): Promise<DisciplineStepState> {
  const key = formData.get("discipline");
  const discipline = typeof key === "string" ? disciplineOf(key) : undefined;
  const persona = discipline?.available
    ? PERSONAS.find((candidate) => candidate.discipline === discipline.key)
    : undefined;
  if (!persona) return { error: CHOICE_MISSING };

  (await cookies()).set(PERSONA_COOKIE, persona.username, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: YEAR,
  });
  redirect("/studio");
}
