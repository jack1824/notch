"use client";

import { useStudioAccent } from "./StudioAccent";
import { techPackHref, type StudioNavItem } from "@/lib/studio-nav";

/**
 * Where a Studio nav item leads. Every item has a fixed route except the tech pack builder,
 * which belongs to a project: it opens the active project's pack, else the lead project's,
 * else (no active projects) the Workbench, where a project is started. Shared by the
 * sidebar, the phone "More" sheet and the command menu so they always agree.
 */
export function useNavHref(): (item: StudioNavItem) => string {
  const { activeProjectId, projects } = useStudioAccent();
  const projectId = activeProjectId ?? projects[0]?.id ?? null;
  return (item) => {
    if (item.key !== "techpack") return item.href;
    return projectId ? techPackHref(projectId) : "/studio/workbench";
  };
}
