// The stages a project moves through are per discipline since B0: see src/lib/disciplines.

/** docs/DATA_MODEL.md, profiles.username */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

/**
 * Usernames that would be shadowed by a static route (static segments win over
 * /[username]) or that we may need later. Checked in onboarding (M4) and mirrored in a
 * database check constraint.
 */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  "_next",
  "about",
  "admin",
  "api",
  "app",
  "assets",
  "auth",
  "brand",
  "brands",
  "demo",
  "dev",
  "help",
  "login",
  "logout",
  "manifest",
  "notch",
  "onboarding",
  "portfolio",
  "pricing",
  "privacy",
  "settings",
  "share_target",
  "signup",
  "static",
  "students",
  "studio",
  "support",
  "terms",
  "tools",
  "www",
]);

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username) && !RESERVED_USERNAMES.has(username);
}

export const DEFAULT_SIZES = ["XS", "S", "M", "L"] as const;
export const DEFAULT_SAMPLE_SIZE = "M";
