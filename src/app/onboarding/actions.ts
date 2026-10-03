"use server";

import { redirect } from "next/navigation";
import { CHOICE_MISSING } from "@/components/onboarding/choices";
import { disciplineOf } from "@/lib/disciplines";
import { setDiscipline } from "@/lib/store/edits-profile";
import { editAsStudent } from "@/lib/store/student";

// The discipline step's Continue (docs/SCREENS.md §12, "Discipline step"): saves the chosen
// branch to the signed-in student's profile (the same edit as Settings), so the Studio opens
// with that branch's tools and new projects start with its stages. Projects already started
// keep theirs. M4 makes the signed-in student the account that just signed up.

export interface DisciplineStepState {
  /** Why nothing was saved, shown under the choices; null until Continue fails. */
  error: string | null;
}

export async function chooseDiscipline(
  _previous: DisciplineStepState,
  formData: FormData,
): Promise<DisciplineStepState> {
  const key = formData.get("discipline");
  const discipline = typeof key === "string" ? disciplineOf(key) : undefined;
  if (!discipline?.available) return { error: CHOICE_MISSING };
  const result = await editAsStudent((t, owner) => setDiscipline(t, owner, discipline.key));
  if (!result.ok) return { error: result.error };
  redirect("/studio");
}
