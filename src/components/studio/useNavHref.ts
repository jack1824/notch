"use client";

import type { StudioProjectRef } from "@/lib/data/studio";
import { isToolId, REEL_GENERATOR, STUDIO_NAV, toolHref, type StudioNavKey } from "@/lib/studio-nav";
import { useStudioAccent } from "./StudioAccent";

const PAGE_HREF = new Map<StudioNavKey, string>([...STUDIO_NAV, REEL_GENERATOR].map((item) => [item.key, item.href]));

/**
 * The project the per-project tools (Range Planner, Fit Log, the tech pack builder) open: the
 * active project (an active one or the draft, never a finished one), else the lead active
 * project, else none (they open the Workbench, where a project is started).
 */
export function useNavProject(): StudioProjectRef | null {
  const { activeProject, projects } = useStudioAccent();
  return activeProject ?? projects[0] ?? null;
}

/**
 * Where a Studio page or tool leads. Pages have fixed routes; tools come from the registry
 * (src/lib/tools.ts), and the per-project ones open useNavProject's project. Shared by the
 * sidebar, the phone "More" sheet and the command menu so they always agree.
 */
export function useNavHref(): (key: StudioNavKey) => string {
  const { activeProject } = useStudioAccent();
  const project = useNavProject();
  return (key) => {
    if (!isToolId(key)) return PAGE_HREF.get(key) ?? "/studio";
    // The active project brings its own tech pack link (a draft's carries its title and color).
    if (key === "tech_pack" && activeProject) return activeProject.techPackHref;
    return toolHref(key, project);
  };
}
