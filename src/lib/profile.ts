import type { Profile } from "./types";
import { disciplineLabel } from "./disciplines";

// What a public portfolio says about its student, beyond the name and bio.

type AboutProfile = Pick<Profile, "discipline" | "year" | "city" | "available_from">;

/** "Open to internships from January". Dates are ISO days, read in UTC so no zone shifts the month. */
function availability(date: string): string {
  const month = new Date(date).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  return `Open to internships from ${month}`;
}

/**
 * The facts in a portfolio's About section, in the order a reader looks for them: the
 * discipline, the year, the city and when the student is free. Empty fields are left out.
 * One fact alone is not a section (it read as a heading over a single line), so a profile
 * with fewer than two gets none: no About section and no About link in the header.
 */
export function aboutFacts(profile: AboutProfile): string[] {
  const facts = [
    profile.discipline.trim() ? disciplineLabel(profile.discipline.trim()) : "",
    profile.year.trim(),
    profile.city.trim() && `Based in ${profile.city.trim()}`,
    profile.available_from ? availability(profile.available_from) : "",
  ].filter(Boolean);
  return facts.length > 1 ? facts : [];
}
