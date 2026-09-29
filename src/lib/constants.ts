import type { StageKey } from "./types";

/** The seven stages every project moves through, in order (docs/SCREENS.md, Project page). */
export const STAGES: readonly { key: StageKey; position: number; label: string }[] = [
  { key: "brief", position: 1, label: "Brief" },
  { key: "research", position: 2, label: "Research" },
  { key: "moodboard", position: 3, label: "Mood board" },
  { key: "sketches", position: 4, label: "Sketches" },
  { key: "fabric", position: 5, label: "Fabric" },
  { key: "techpack", position: 6, label: "Tech pack" },
  { key: "final", position: 7, label: "Final looks" },
];

export const STAGE_COUNT = STAGES.length;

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
