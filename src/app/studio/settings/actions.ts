"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { setDiscipline, setPortfolioTheme, updateProfile, type ProfilePatch } from "@/lib/store/edits-profile";
import { editAsStudent as edit } from "@/lib/store/student";

// Settings (round 3, N1): the student's profile, branch and portfolio theme. Each checks its
// input, runs one edit from src/lib/store/edits-profile.ts as the signed-in student and
// answers with an ActionResult. Onboarding's Continue saves the branch with the same edit.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Text = (max: number) => z.string().max(max).nullable().optional();

const Profile = z.object({
  fullName: z.string().max(200).optional(),
  bio: Text(1000),
  year: Text(100),
  city: Text(100),
  contactEmail: Text(200),
  instagram: Text(300),
  linkedin: Text(300),
  availableFrom: Text(20),
});

/** Name, bio, year, city, contact links and availability. Only the fields sent change; "" or null clears one. */
export async function saveProfile(input: z.input<typeof Profile>): Promise<ActionResult> {
  const data = Profile.safeParse(input);
  if (!data.success) return INVALID;
  const value = data.data;
  const patch: ProfilePatch = {
    full_name: value.fullName,
    bio: value.bio,
    year: value.year,
    city: value.city,
    contact_email: value.contactEmail,
    instagram: value.instagram,
    linkedin: value.linkedin,
    available_from: value.availableFrom,
  };
  return edit((t, owner) => {
    updateProfile(t, owner, patch);
    return null;
  });
}

/** The branch: new projects' stages and the sidebar's tools. Projects already started keep theirs. */
export async function saveDiscipline(key: string): Promise<ActionResult> {
  const data = z.string().max(40).safeParse(key);
  if (!data.success) return INVALID;
  return edit((t, owner) => {
    setDiscipline(t, owner, data.data);
    return null;
  });
}

/** The public portfolio's look: light or dark. */
export async function savePortfolioTheme(theme: string): Promise<ActionResult> {
  const data = z.enum(["light", "dark"]).safeParse(theme);
  if (!data.success) return INVALID;
  return edit((t, owner) => {
    setPortfolioTheme(t, owner, data.data);
    return null;
  });
}
