import { isValidUsername } from "./constants";

// The public demo (/demo): visitors look around a seeded student's Studio before signing up.
// Which students can be opened that way is configuration (NOTCH_DEMO_PERSONAS, comma separated),
// never code; without it, the two seeded demo students. /demo/enter only signs a browser in as
// one of these, so a real student's Studio can never be opened from a link.

const DEFAULT_DEMO_PERSONAS = "aditirao,kabirmenon";

export function demoPersonas(): string[] {
  const listed = (process.env.NOTCH_DEMO_PERSONAS ?? DEFAULT_DEMO_PERSONAS)
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(isValidUsername);
  return [...new Set(listed)];
}

export function isDemoPersona(username: string | null | undefined): username is string {
  return typeof username === "string" && demoPersonas().includes(username);
}
