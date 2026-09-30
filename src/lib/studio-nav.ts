import { templateFor, type ToolId } from "./disciplines";
import { sidebarTools, TOOLS } from "./tools";
import type { UUID } from "./types";

// The Studio's navigation (docs/mockups/StudioNav.dc.html v2, docs/SCREENS.md §3): the sidebar
// on desktop, the bottom tab bar and its "More" sheet on phones, and the command menu's "Go to"
// commands all read from here, so a page is named the same everywhere.
//
// Two kinds of destination: the Studio's own pages (STUDIO_NAV, fixed routes) and the tools,
// which come from the tool registry (src/lib/tools.ts) and are grouped by the student's
// discipline: the branch's own tools, then the shared ones. Pages and tools that are not
// built yet open a coming-soon page at their own route that says what they will do and, for
// the tools, when they arrive. That copy lives here too.

/** The Studio's own pages. */
export type StudioPageKey =
  | "today"
  | "swatchbook"
  | "workbench"
  | "someday"
  | "frontrow"
  | "calendar"
  | "opportunities"
  | "materials"
  | "collaborators"
  | "reels";

/** Anything the nav can point at: a Studio page or a tool (by its registry id). */
export type StudioNavKey = StudioPageKey | ToolId;

export interface ComingSoon {
  /** The page heading, e.g. "Someday". */
  title: string;
  /** One or two plain sentences on what it will do. */
  description: string;
  /** When it arrives, in plain words (the branch tools; the Studio pages have no date yet). */
  arrives?: string;
  /** A tool's page, titled at the tool title size (40) rather than a Studio page's (44). */
  tool?: boolean;
}

export interface StudioNavItem {
  key: StudioPageKey;
  label: string;
  href: string;
  /** Set for pages that are not built yet; the route shows this panel. */
  soon?: ComingSoon;
  /**
   * Listed in the sidebar. Material library and Collaborators left it in v2 and are reached
   * from the command menu and the phone "More" sheet; their pages stay.
   */
  sidebar: boolean;
}

/** The route segment for a Studio page that is not built yet: /studio/{slug}. */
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
    tool: true,
  },
};

/** The Studio items, in the StudioNav.dc.html order. The sidebar shows the first seven. */
export const STUDIO_NAV: readonly StudioNavItem[] = [
  { key: "today", label: "Today", href: "/studio", sidebar: true },
  { key: "swatchbook", label: "Swatchbook", href: "/studio/swatchbook", sidebar: true },
  { key: "workbench", label: "Workbench", href: "/studio/workbench", sidebar: true },
  { key: "someday", label: "Someday", href: "/studio/someday", soon: COMING_SOON.someday, sidebar: true },
  { key: "frontrow", label: "Front Row", href: "/studio/front-row", sidebar: true },
  { key: "calendar", label: "Calendar", href: "/studio/calendar", soon: COMING_SOON.calendar, sidebar: true },
  {
    key: "opportunities",
    label: "Opportunities",
    href: "/studio/opportunities",
    soon: COMING_SOON.opportunities,
    sidebar: true,
  },
  {
    key: "materials",
    label: "Material library",
    href: "/studio/materials",
    soon: COMING_SOON.materials,
    sidebar: false,
  },
  {
    key: "collaborators",
    label: "Collaborators",
    href: "/studio/collaborators",
    soon: COMING_SOON.collaborators,
    sidebar: false,
  },
];

/** The Studio items in the sidebar (StudioNav.dc.html v2): Today to Opportunities. */
export const SIDEBAR_STUDIO_NAV: readonly StudioNavItem[] = STUDIO_NAV.filter((item) => item.sidebar);

/** The reel generator: not built, out of the sidebar since v2, still in the command menu. */
export const REEL_GENERATOR: StudioNavItem = {
  key: "reels",
  label: "Reel generator",
  href: "/studio/tools/reels",
  soon: COMING_SOON.reels,
  sidebar: false,
};

const PAGES: readonly StudioNavItem[] = [...STUDIO_NAV, REEL_GENERATOR];

export function techPackHref(projectId: UUID): string {
  return `/studio/tools/tech-pack/${projectId}`;
}

export function workbenchHref(projectId: UUID): string {
  return `/studio/workbench/${projectId}`;
}

/** The phone tab bar (SCREENS.md §3): four destinations, then "More" for everything else. */
export const MOBILE_TABS: readonly StudioNavKey[] = ["today", "swatchbook", "workbench", "frontrow"];

/**
 * The Studio items without a tab, first in the phone "More" sheet: Someday, Calendar,
 * Opportunities, and Material library and Collaborators, which left the sidebar in v2.
 */
export const MORE_STUDIO_NAV: readonly StudioNavItem[] = STUDIO_NAV.filter(
  (item) => !MOBILE_TABS.includes(item.key),
);

// ---------------------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------------------

export function isToolId(key: string): key is ToolId {
  return Object.hasOwn(TOOLS, key);
}

export interface ToolGroup {
  /** "branch" for the discipline's own tools, "shared" for the tools every branch gets. */
  key: "branch" | "shared";
  /** "Textile tools", "Fashion design tools", "Shared tools", or "Tools" when it is the only group. */
  label: string;
  tools: readonly ToolId[];
}

/**
 * The sidebar's tool groups for a discipline (StudioNav.dc.html v2): the branch's own tools
 * under "Textile tools" or "Fashion design tools", then "Shared tools". A branch without
 * tools of its own yet gets one group, called "Tools".
 */
export function sidebarToolGroups(discipline: string): ToolGroup[] {
  const { branch, branchLabel, shared } = sidebarTools(discipline);
  if (!branchLabel || branch.length === 0) return [{ key: "shared", label: "Tools", tools: shared }];
  return [
    { key: "branch", label: branchLabel, tools: branch },
    { key: "shared", label: "Shared tools", tools: shared },
  ];
}

/**
 * Every tool a student of this discipline can reach, grouped as in the sidebar: the sidebar's
 * tools, then the ones their stages offer that the sidebar leaves out (Motif Tracer, Research
 * boards, Croqui library, Line-up, Fabric and trims), added to the first group. The command
 * menu lists these.
 */
export function reachableToolGroups(discipline: string): ToolGroup[] {
  const groups = sidebarToolGroups(discipline);
  const listed = new Set(groups.flatMap((group) => group.tools));
  const extra = [...new Set(templateFor(discipline).flatMap((stage) => stage.tools))].filter(
    (id) => !listed.has(id),
  );
  if (extra.length === 0) return groups;
  const [first, ...rest] = groups;
  return [{ ...first, tools: [...first.tools, ...extra] }, ...rest];
}

/**
 * Every item the phone nav shows for a discipline: the tabs, then the "More" sheet's Studio
 * items and tools. The tab bar marks "More" when the page is one of the sheet's.
 */
export function mobileNavKeys(discipline: string): StudioNavKey[] {
  return [
    ...MOBILE_TABS,
    ...MORE_STUDIO_NAV.map((item) => item.key),
    ...sidebarToolGroups(discipline).flatMap((group) => group.tools),
  ];
}

/** The project a per-project tool opens, as the Studio refers to it. */
export interface NavProject {
  id: UUID;
  /** The project's Workbench link; a draft's carries its ?title=&color=. */
  href: string;
}

/**
 * Where a tool opens. Per-project tools (Range Planner, Fit Log, the tech pack builder) open
 * `project`, the active one or else the lead project; with no project they open the
 * Workbench, where one is started. A draft project's link carries its title and color, and so
 * does the tool's.
 */
export function toolHref(id: ToolId, project: NavProject | null): string {
  const tool = TOOLS[id];
  if (!tool.perProject || !project) return tool.href(null);
  const query = project.href.indexOf("?");
  return tool.href(project.id) + (query === -1 ? "" : project.href.slice(query));
}

// ---------------------------------------------------------------------------------------
// Labels, routes and the active item
// ---------------------------------------------------------------------------------------

/** The name of a page or tool, as the nav writes it. */
export function navLabel(key: StudioNavKey): string {
  if (isToolId(key)) return TOOLS[key].label;
  return PAGES.find((item) => item.key === key)?.label ?? key;
}

/** Whether a page or tool is not built yet (it opens a coming-soon page). */
export function isComingSoon(key: StudioNavKey): boolean {
  if (isToolId(key)) return !TOOLS[key].built;
  return PAGES.find((item) => item.key === key)?.soon !== undefined;
}

/** The route a key owns, with "*" standing for a project id in a project's tools. */
function routeOf(key: StudioNavKey): string {
  if (isToolId(key)) return TOOLS[key].href("*");
  return PAGES.find((item) => item.key === key)?.href ?? "";
}

/** Every key, pages first, then the tools in registry order (Range Planner before Line-up). */
export const NAV_KEYS: readonly StudioNavKey[] = [
  ...PAGES.map((item) => item.key),
  ...(Object.keys(TOOLS) as ToolId[]),
];

function segmentsOf(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/**
 * Which nav item a pathname belongs to, among `among` (every key by default): the most
 * specific match. Today matches only /studio itself; every other item matches its route and
 * everything under it, so /studio/workbench/<id>/range is the Range Planner, while
 * /studio/workbench/<id>/mock-jury stays the Workbench. Pass the keys a menu shows to get the
 * item to mark in it: a Textile student has no Range Planner, so the same page marks the
 * Workbench in their sidebar.
 */
export function activeNavKey(pathname: string, among: readonly StudioNavKey[] = NAV_KEYS): StudioNavKey | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/studio") return among.includes("today") ? "today" : null;
  const segments = segmentsOf(path);
  let best: StudioNavKey | null = null;
  let bestLength = 0;
  for (const key of among) {
    if (key === "today") continue;
    const pattern = segmentsOf(routeOf(key));
    // Longer patterns are more specific; on a tie the earlier key wins.
    if (pattern.length === 0 || pattern.length > segments.length || pattern.length <= bestLength) continue;
    if (pattern.every((part, index) => part === "*" || part === segments[index])) {
      best = key;
      bestLength = pattern.length;
    }
  }
  return best;
}

/**
 * The tool pages, where the floating capture button stays out of the way of the tool's own
 * controls (SCREENS.md §3): everything under /studio/tools, the Sample Log, Craft studies and
 * Print Studio, and a project's tools (/studio/workbench/<id>/<tool>).
 */
export function isToolPage(pathname: string): boolean {
  const segments = segmentsOf(pathname);
  if (segments[0] !== "studio") return false;
  if (segments[1] === "tools" && segments.length > 2) return true;
  if (segments[1] === "samples" || segments[1] === "crafts" || segments[1] === "print") return true;
  return segments[1] === "workbench" && segments.length > 3;
}

// ---------------------------------------------------------------------------------------
// Coming-soon pages for the tools
// ---------------------------------------------------------------------------------------

/**
 * When a tool arrives, in plain words, by the milestone docs/BRANCH_AI_PLAN.md §9 builds it
 * in. The order after the core Studio: the first textile tools (N2), the studio assistant
 * (N3), the fashion design tools (N4), the second textile tools (N5), Print Studio (N6).
 */
const ARRIVES: Record<string, string> = {
  N2: "Arrives with the first set of textile tools, next after the core Studio.",
  N3: "Arrives with the studio assistant, after the first textile tools.",
  N4: "Arrives with the fashion design tools, after the studio assistant.",
  N5: "Arrives with the second set of textile tools, after the fashion design tools.",
  N6: "Arrives last, after the textile and fashion design tools.",
};

function toolSoon(id: ToolId): ComingSoon {
  const tool = TOOLS[id];
  return { title: tool.label, description: tool.description, arrives: ARRIVES[tool.milestone], tool: true };
}

/** Mock jury practice (SCREENS.md §27): a project page of the studio assistant, not a registry tool. */
export const MOCK_JURY_SOON: ComingSoon = {
  title: "Mock jury",
  description:
    "Practice for your jury with questions drawn from your own project, easiest first. Answer each one and get short feedback on what was strong and what was missing.",
  arrives: ARRIVES.N3,
  tool: true,
};

/** The last segment of a tool's route: "/studio/tools/repeat-maker" is "repeat-maker". */
function lastSegment(href: string): string {
  return segmentsOf(href.split("?")[0]).at(-1) ?? "";
}

/** Unbuilt tools whose route matches `shape`, by their route's last segment (first tool wins). */
function soonTools(shape: (href: string) => boolean): Map<string, ComingSoon> {
  const pages = new Map<string, ComingSoon>();
  for (const tool of Object.values(TOOLS)) {
    const href = tool.href("*");
    if (tool.built || !shape(href)) continue;
    const slug = lastSegment(href);
    if (!pages.has(slug)) pages.set(slug, toolSoon(tool.id));
  }
  return pages;
}

/** /studio/{slug}: the Studio pages not built yet, then the tools that live there (samples, crafts, print). */
const STUDIO_SOON = new Map<string, ComingSoon>([
  ...(Object.keys(COMING_SOON) as (ComingSoonSlug | "reels")[])
    .filter((slug) => slug !== "reels")
    .map((slug) => [slug, COMING_SOON[slug]] as const),
  ...soonTools((href) => /^\/studio\/[^/]+$/.test(href)),
]);

/** /studio/tools/{slug}: repeat-maker, colorways, weave-studio, motif-tracer, croquis. */
const TOOL_SOON = soonTools((href) => /^\/studio\/tools\/[^/*]+$/.test(href));

/** /studio/workbench/{projectId}/{slug}: range, boards, materials, fit, and mock-jury. */
const PROJECT_TOOL_SOON = new Map<string, ComingSoon>([
  ...soonTools((href) => /^\/studio\/workbench\/\*\/[^/]+$/.test(href)),
  ["mock-jury", MOCK_JURY_SOON],
]);

/** The Studio pages with a coming-soon page at /studio/{slug}. */
export const STUDIO_SOON_SLUGS: readonly string[] = [...STUDIO_SOON.keys()];
/** The tools with a coming-soon page at /studio/tools/{slug}. */
export const TOOL_SOON_SLUGS: readonly string[] = [...TOOL_SOON.keys()];
/** A project's tools with a coming-soon page at /studio/workbench/{projectId}/{slug}. */
export const PROJECT_TOOL_SOON_SLUGS: readonly string[] = [...PROJECT_TOOL_SOON.keys()];

export function studioComingSoon(slug: string): ComingSoon | null {
  return STUDIO_SOON.get(slug) ?? null;
}

export function toolComingSoon(slug: string): ComingSoon | null {
  return TOOL_SOON.get(slug) ?? null;
}

export function projectToolComingSoon(slug: string): ComingSoon | null {
  return PROJECT_TOOL_SOON.get(slug) ?? null;
}
