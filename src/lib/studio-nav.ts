import type { UUID } from "./types";

// The Studio's navigation (docs/mockups/StudioNav.dc.html, docs/SCREENS.md §3): the sidebar
// on desktop, the bottom tab bar and its "More" sheet on phones, and the command bar's "Go to"
// commands all read from here, so a page is named the same everywhere.
//
// Items that are not built yet ("soon") open a coming-soon panel at their own route that says
// what they will do. That copy lives here too.

export type StudioNavKey =
  | "today"
  | "swatchbook"
  | "workbench"
  | "someday"
  | "frontrow"
  | "calendar"
  | "opportunities"
  | "materials"
  | "collaborators"
  | "generator"
  | "motion"
  | "reels"
  | "techpack";

export interface ComingSoon {
  /** The panel heading, e.g. "Someday". */
  title: string;
  /** One or two plain sentences on what it will do. */
  description: string;
}

export interface StudioNavItem {
  key: StudioNavKey;
  label: string;
  href: string;
  /** Set for items that are not built yet; the route shows this panel. */
  soon?: ComingSoon;
}

/** The route segment for a "coming soon" Studio page: /studio/{slug}. */
export type ComingSoonSlug = "someday" | "calendar" | "opportunities" | "materials" | "collaborators";

export const COMING_SOON: Record<ComingSoonSlug | "reels", ComingSoon> = {
  someday: {
    title: "Someday",
    description:
      "A place for ideas you are not ready to start. Voice notes, scans and half-formed thoughts wait here until one becomes a project.",
  },
  calendar: {
    title: "Calendar",
    description:
      "Your juries, submissions and industry dates in one place, with a reminder before each one.",
  },
  opportunities: {
    title: "Opportunities",
    description:
      "Internships, paid briefs and competitions that match your discipline, your work and your city.",
  },
  materials: {
    title: "Material library",
    description:
      "The fabrics, trims and suppliers you have used or want to try, with swatches, counts and prices.",
  },
  collaborators: {
    title: "Collaborators",
    description:
      "Find photographers, stylists and models from other courses, and credit them on the projects you make together.",
  },
  reels: {
    title: "Reel generator",
    description:
      "Turn a lookbook into a short vertical reel, cut to the beat, ready for Instagram.",
  },
};

export const STUDIO_NAV: readonly StudioNavItem[] = [
  { key: "today", label: "Today", href: "/studio" },
  { key: "swatchbook", label: "Swatchbook", href: "/studio/swatchbook" },
  { key: "workbench", label: "Workbench", href: "/studio/workbench" },
  { key: "someday", label: "Someday", href: "/studio/someday", soon: COMING_SOON.someday },
  { key: "frontrow", label: "Front Row", href: "/studio/front-row" },
  { key: "calendar", label: "Calendar", href: "/studio/calendar", soon: COMING_SOON.calendar },
  {
    key: "opportunities",
    label: "Opportunities",
    href: "/studio/opportunities",
    soon: COMING_SOON.opportunities,
  },
  { key: "materials", label: "Material library", href: "/studio/materials", soon: COMING_SOON.materials },
  {
    key: "collaborators",
    label: "Collaborators",
    href: "/studio/collaborators",
    soon: COMING_SOON.collaborators,
  },
];

/**
 * The Tools group. The tech pack builder belongs to a project, so its href is built from
 * the active project with techPackHref(); the one here is only the route's prefix.
 */
export const TOOLS_NAV: readonly StudioNavItem[] = [
  { key: "generator", label: "Portfolio generator", href: "/studio/tools/portfolio-generator" },
  { key: "motion", label: "3D motion ads", href: "/studio/tools/motion-ad" },
  { key: "reels", label: "Reel generator", href: "/studio/tools/reels", soon: COMING_SOON.reels },
  { key: "techpack", label: "Tech pack builder", href: "/studio/tools/tech-pack" },
];

export function techPackHref(projectId: UUID): string {
  return `/studio/tools/tech-pack/${projectId}`;
}

export function workbenchHref(projectId: UUID): string {
  return `/studio/workbench/${projectId}`;
}

/** The phone tab bar (SCREENS.md §3): four destinations, then "More" for everything else. */
export const MOBILE_TABS: readonly StudioNavKey[] = ["today", "swatchbook", "workbench", "frontrow"];

/**
 * Which nav item a pathname belongs to. Today matches only /studio itself; every other item
 * matches its route and everything under it.
 */
export function activeNavKey(pathname: string): StudioNavKey | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/studio") return "today";
  for (const item of [...STUDIO_NAV, ...TOOLS_NAV]) {
    if (item.key === "today") continue;
    if (path === item.href || path.startsWith(`${item.href}/`)) return item.key;
  }
  return null;
}
