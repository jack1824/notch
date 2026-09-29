import { ID } from "@/lib/mock/ids";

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
      { label: "Log in", href: "/login", milestone: "M4" },
      { label: "Save to Notch", href: "/share-target", milestone: "M5" },
    ],
  },
  {
    title: "Studio",
    routes: [
      { label: "Today", href: "/studio", milestone: "M3" },
      { label: "Swatchbook", href: "/studio/swatchbook", milestone: "M3" },
      { label: "Workbench", href: "/studio/workbench", milestone: "M3" },
      {
        label: "Workbench project",
        href: `/studio/workbench/${ID.project.monsoon}`,
        milestone: "M3",
      },
      { label: "Front Row", href: "/studio/front-row", milestone: "M3" },
    ],
  },
  {
    title: "Tools",
    routes: [
      {
        label: "Portfolio generator",
        href: "/studio/tools/portfolio-generator",
        milestone: "M3",
      },
      { label: "3D motion ads", href: "/studio/tools/motion-ad", milestone: "M3" },
      {
        label: "Tech pack builder",
        href: `/studio/tools/tech-pack/${ID.project.monsoon}`,
        milestone: "M3",
      },
      { label: "Components (development)", href: "/dev/components", milestone: "M1" },
    ],
  },
];
