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

/**
 * What each stage is for, shown in the Workbench stage panel while a stage has no summary
 * of its own (docs/SCREENS.md §6). Tech pack and Final looks are the Workbench mockup's
 * sentences (Workbench.dc.html:114-115); the rest are written to match them.
 */
export const STAGE_GUIDE: Record<StageKey, string> = {
  brief: "Say what the project sets out to do and who it is for, then take it to your mentor.",
  research: "Gather references from climate, craft, archives and the street. Keep what you would cite.",
  moodboard: "Pick the images that set the mood and lock a named palette of four or five colors.",
  sketches: "Draw the line-up, then choose the looks you will make.",
  fabric: "Sample the fabric, test the dyes and prints, and note where each one comes from.",
  techpack:
    "Flats and measurements are in. Add the bill of materials and print placement, then this stage is complete.",
  final: "Add photos from your shoot. Publishing turns all seven stages into your portfolio page.",
};

/**
 * The "Still needed" checklist a stage starts with when it has none of its own
 * (docs/SCREENS.md §6). Tech pack is the Workbench mockup's list (Workbench.dc.html:64-67).
 */
export const DEFAULT_CHECKLIST: Record<StageKey, readonly string[]> = {
  brief: ["Project statement", "Who it is for", "Mentor sign-off"],
  research: ["Visual references", "Craft and material notes", "Research summary"],
  moodboard: ["Mood board images", "A named palette", "Mentor review"],
  sketches: ["Line-up of all looks", "Choose the final looks", "Review with your mentor"],
  fabric: ["Fabric swatches", "Dye and print tests", "Supplier notes"],
  techpack: ["Front and back flats", "Measurement chart", "Bill of materials", "Print placement guide"],
  final: ["Photos of every look", "A hero photo", "A caption for each look"],
};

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
