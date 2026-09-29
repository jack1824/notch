"use client";

import { useStudioAccent } from "./StudioAccent";
import { techPackHref, type StudioNavItem } from "@/lib/studio-nav";

/**
 * Where a Studio nav item leads. Every item has a fixed route except the tech pack builder,
 * which belongs to a project: it opens the active project's pack (an active project or the
 * draft, never a finished one), else the lead project's, else (no active projects) the
 * Workbench, where a project is started. Shared by the sidebar, the phone "More" sheet and
 * the command menu so they always agree.
 */
export function useNavHref(): (item: StudioNavItem) => string {
  const { activeProject, projects } = useStudioAccent();
  const pack = activeProject?.techPackHref ?? (projects[0] ? techPackHref(projects[0].id) : "/studio/workbench");
  return (item) => (item.key === "techpack" ? pack : item.href);
}
