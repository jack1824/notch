import { ID } from "@/lib/mock/ids";
import { SHOWCASE_ID } from "@/lib/mock/showcase";

// Every route in the CLAUDE.md folder structure, with mock params filled in, so the
// placeholder pages can link to each other. Temporary: goes when the real screens land.

export interface RouteLink {
  label: string;
  href: string;
  /** Milestone that builds the real screen. */
  milestone: string;
}

export const ROUTE_GROUPS: { title: string; routes: RouteLink[] }[] = [
  {
    title: "Public",
    routes: [
      { label: "Homepage", href: "/", milestone: "M2" },
      { label: "Aditi's portfolio", href: "/aditirao", milestone: "M2" },
      {
        label: "Project page",
        href: "/aditirao/monsoon-reworked-in-khadi",
        milestone: "M2",
      },
      { label: "Start your portfolio (onboarding)", href: "/onboarding", milestone: "N1" },
      { label: "Onboarding as someone new", href: "/onboarding?new=1", milestone: "N1" },
      { label: "Log in", href: "/login", milestone: "M4" },
      { label: "Save to Notch", href: "/share-target", milestone: "M5" },
    ],
  },
  {
    title: "Studio",
    routes: [
      { label: "Today", href: "/studio", milestone: "M3" },
      { label: "Today, empty", href: "/studio?empty=1", milestone: "M3" },
      { label: "Swatchbook", href: "/studio/swatchbook", milestone: "M3" },
      { label: "Swatchbook, empty", href: "/studio/swatchbook?empty=1", milestone: "M3" },
      { label: "Swatchbook, filtered by red", href: "/studio/swatchbook?color=8E3328", milestone: "M3" },
      { label: "Workbench", href: "/studio/workbench", milestone: "M3" },
      { label: "New project", href: "/studio/workbench?new=1", milestone: "M3" },
      { label: "Monsoon, on the Workbench", href: `/studio/workbench/${ID.project.monsoon}`, milestone: "M3" },
      { label: "Front Row", href: "/studio/front-row", milestone: "M3" },
      { label: "Front Row, empty", href: "/studio/front-row?empty=1", milestone: "M3" },
      { label: "Someday", href: "/studio/someday", milestone: "M3" },
      { label: "Calendar", href: "/studio/calendar", milestone: "M8" },
      { label: "Material library (coming soon)", href: "/studio/materials", milestone: "M3" },
      { label: "Opportunities (coming soon)", href: "/studio/opportunities", milestone: "M3" },
      { label: "Collaborators (coming soon)", href: "/studio/collaborators", milestone: "M3" },
      { label: "Settings", href: "/studio/settings", milestone: "N1" },
      {
        label: "Indigo workwear, on the Workbench (view as Kabir first)",
        href: `/studio/workbench/${SHOWCASE_ID.project.kabirIndigo}`,
        milestone: "B0",
      },
    ],
  },
  {
    title: "Tools",
    routes: [
      { label: "Portfolio generator", href: "/studio/tools/portfolio-generator", milestone: "M3" },
      { label: "3D motion ads", href: "/studio/tools/motion-ad", milestone: "M3" },
      { label: "Reel generator (coming soon)", href: "/studio/tools/reels", milestone: "M3" },
      {
        label: "Tech pack builder, Monsoon",
        href: `/studio/tools/tech-pack/${ID.project.monsoon}`,
        milestone: "M3",
      },
      {
        label: "Tech pack builder, Kolam (starts empty)",
        href: `/studio/tools/tech-pack/${ID.project.kolam}`,
        milestone: "M3",
      },
      { label: "Components (development)", href: "/dev/components", milestone: "M1" },
    ],
  },
  {
    // Coming-soon pages until each tool is built (docs/BRANCH_AI_PLAN.md §4 to §7).
    title: "Branch tools",
    routes: [
      { label: "Repeat Maker", href: "/studio/tools/repeat-maker", milestone: "N2" },
      { label: "Colorway Studio", href: "/studio/tools/colorways", milestone: "N2" },
      { label: "Sample Log", href: "/studio/samples", milestone: "N2" },
      { label: "Weave Draft Studio", href: "/studio/tools/weave-studio", milestone: "N5" },
      { label: "Craft studies", href: "/studio/crafts", milestone: "N5" },
      { label: "Motif Tracer", href: "/studio/tools/motif-tracer", milestone: "N5" },
      { label: "Croqui library", href: "/studio/tools/croquis", milestone: "N4" },
      { label: "Range Planner, Monsoon", href: `/studio/workbench/${ID.project.monsoon}/range`, milestone: "N4" },
      { label: "Fit Log, Monsoon", href: `/studio/workbench/${ID.project.monsoon}/fit`, milestone: "N4" },
      {
        label: "Fabric and trims, Monsoon",
        href: `/studio/workbench/${ID.project.monsoon}/materials`,
        milestone: "N4",
      },
      { label: "Research boards, Monsoon", href: `/studio/workbench/${ID.project.monsoon}/boards`, milestone: "N4" },
      { label: "Line-up, Monsoon", href: `/studio/workbench/${ID.project.monsoon}/lineup`, milestone: "N4" },
      { label: "Mock jury, Monsoon", href: `/studio/workbench/${ID.project.monsoon}/mock-jury`, milestone: "N3" },
      { label: "Print Studio", href: "/studio/tools/print-studio", milestone: "N6" },
    ],
  },
];
