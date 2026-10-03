import { isValidUsername } from "../constants";
import { cleanDate } from "../dates";
import { DEFAULT_DISCIPLINE, disciplineOf } from "../disciplines";
import type { PortfolioTheme, Profile } from "../types";
import { EditError, paragraph, short, type EditContext } from "./edits";
import type { Tables } from "./tables";

// The student's own profile (round 3, N1 Settings and onboarding) and, until M4 brings
// accounts, making a test student on /dev. Pure, like ./edits.ts.

export const PROFILE_LIMITS = { name: 80, bio: 400, year: 40, city: 60, email: 120, handle: 200 } as const;

/** What Settings changes. A field left out stays as it is; "" or null clears an optional one. */
export interface ProfilePatch {
  full_name?: string;
  bio?: string | null;
  /** "Final year" */
  year?: string | null;
  city?: string | null;
  contact_email?: string | null;
  /** "@handle" or a profile address. */
  instagram?: string | null;
  /** A LinkedIn profile name or address. */
  linkedin?: string | null;
  /** "Open to internships from": a date, or null. */
  available_from?: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A web address that is http or https, or null. */
function webAddress(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** An Instagram handle ("@aditi.prints" kept as "aditi.prints") or an instagram.com address. */
function cleanInstagram(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    const href = webAddress(value);
    if (!href || !/(^|\.)instagram\.com$/i.test(new URL(href).hostname)) throw new EditError("Enter your Instagram handle, like @yourname.");
    return href;
  }
  const handle = value.replace(/^@/, "");
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) throw new EditError("Enter your Instagram handle, like @yourname.");
  return handle;
}

/** A LinkedIn profile name ("aditi-rao") or a linkedin.com address. */
function cleanLinkedIn(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    const href = webAddress(value);
    if (!href || !/(^|\.)linkedin\.com$/i.test(new URL(href).hostname)) throw new EditError("Enter your LinkedIn address, like linkedin.com/in/yourname.");
    return href;
  }
  if (/^(www\.)?linkedin\.com\//i.test(value)) return cleanLinkedIn(`https://${value}`);
  if (!/^[A-Za-z0-9-]{3,100}$/.test(value)) throw new EditError("Enter your LinkedIn address, like linkedin.com/in/yourname.");
  return value;
}

/** Settings: name, bio, year, city, contact links and availability. Every field checked before any is saved. */
export function updateProfile(t: Tables, owner: Profile, patch: ProfilePatch): Profile {
  const profile = t.profiles.find((candidate) => candidate.id === owner.id);
  if (!profile) throw new EditError("Your profile is not in this Studio.");
  const next = { ...profile };
  if (patch.full_name !== undefined) {
    const name = short(patch.full_name, PROFILE_LIMITS.name);
    if (!name) throw new EditError("Write your name.");
    next.full_name = name;
  }
  if (patch.bio !== undefined) next.bio = paragraph(patch.bio, PROFILE_LIMITS.bio) ?? "";
  if (patch.year !== undefined) next.year = short(patch.year, PROFILE_LIMITS.year) ?? "";
  if (patch.city !== undefined) next.city = short(patch.city, PROFILE_LIMITS.city) ?? "";
  if (patch.contact_email !== undefined) {
    const email = short(patch.contact_email, PROFILE_LIMITS.email);
    if (email && !EMAIL.test(email)) throw new EditError("Enter an email address, like name@example.com.");
    next.contact_email = email;
  }
  if (patch.instagram !== undefined) {
    const value = short(patch.instagram, PROFILE_LIMITS.handle);
    next.instagram = value ? cleanInstagram(value) : null;
  }
  if (patch.linkedin !== undefined) {
    const value = short(patch.linkedin, PROFILE_LIMITS.handle);
    next.linkedin = value ? cleanLinkedIn(value) : null;
  }
  if (patch.available_from !== undefined) {
    const date = patch.available_from ? cleanDate(patch.available_from) : null;
    if (patch.available_from && !date) throw new EditError("Enter the date as a date, like 2027-01-15.");
    next.available_from = date;
  }
  Object.assign(profile, next);
  return profile;
}

/**
 * The student's branch (Settings and onboarding's Continue): the stages new projects start with
 * and the sidebar's tools. Projects already started keep theirs.
 */
export function setDiscipline(t: Tables, owner: Profile, key: string): Profile {
  if (!disciplineOf(key)?.available) throw new EditError("That branch is not open yet.");
  const profile = t.profiles.find((candidate) => candidate.id === owner.id);
  if (!profile) throw new EditError("Your profile is not in this Studio.");
  profile.discipline = key;
  return profile;
}

/** The public portfolio's look: light or dark. */
export function setPortfolioTheme(t: Tables, owner: Profile, theme: PortfolioTheme): Profile {
  if (theme !== "light" && theme !== "dark") throw new EditError("Choose light or dark.");
  const profile = t.profiles.find((candidate) => candidate.id === owner.id);
  if (!profile) throw new EditError("Your profile is not in this Studio.");
  profile.portfolio_theme = theme;
  return profile;
}

/** A free username for a name: "Test Student" becomes "teststudent", then "teststudent2". */
export function usernameFor(t: Tables, fullName: string): string {
  const base =
    fullName
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 24) || "student";
  const padded = base.length < 3 ? `${base}student`.slice(0, 24) : base;
  const taken = new Set(t.profiles.map((profile) => profile.username));
  let username = padded;
  for (let n = 2; taken.has(username) || !isValidUsername(username); n++) username = `${padded}${n}`;
  return username;
}

export interface NewStudentInput {
  fullName: string;
  /** An available discipline key; Fashion design when left out. */
  discipline?: string;
}

/**
 * "Create a test student" on /dev (until M4 brings sign-up): a profile with a free username,
 * starting empty (no projects, items or visits); their first project gets their branch's stages.
 */
export function createStudent(t: Tables, input: NewStudentInput, ctx: EditContext): Profile {
  const fullName = short(input.fullName, PROFILE_LIMITS.name);
  if (!fullName) throw new EditError("Write the student's name.");
  const discipline = input.discipline ?? DEFAULT_DISCIPLINE;
  if (!disciplineOf(discipline)?.available) throw new EditError("That branch is not open yet.");
  const profile: Profile = {
    id: ctx.newId(),
    username: usernameFor(t, fullName),
    full_name: fullName,
    bio: "",
    discipline,
    year: "",
    city: "",
    available_from: null,
    portfolio_theme: "light",
    contact_email: null,
    instagram: null,
    linkedin: null,
    created_at: ctx.now,
  };
  t.profiles.push(profile);
  return profile;
}
