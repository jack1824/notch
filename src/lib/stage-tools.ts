import type { ToolId } from "./disciplines";
import { TOOLS } from "./tools";
import type { UUID } from "./types";

// The tools a Workbench stage offers (its template's `tools`, docs/BRANCH_AI_PLAN.md §3), as
// links in the stage panel's "Tools for this stage" row (docs/plans/round3/n1.md §4f). A
// built tool opens on the project: a per-project tool at its own route, any other with
// ?project= (the toolkit pages read it). A tool not built yet links to its coming-soon page.

export interface StageToolLink {
  id: ToolId;
  /** "Open Fabric and trims" for a built tool, the tool's name for one coming soon. */
  label: string;
  href: string;
  /** Not built yet: the link opens its coming-soon page. */
  comingSoon: boolean;
}

export interface StageToolOptions {
  /** The stage already shows the tech pack preview with its own "Open in tech pack builder". */
  techPackStage: boolean;
  /**
   * The project is in progress. The tools open projects in progress only, so a finished
   * project gets no links (one would open another project).
   */
  inProgress: boolean;
}

export function stageToolLinks(tools: readonly ToolId[], projectId: UUID, { techPackStage, inProgress }: StageToolOptions): StageToolLink[] {
  if (!inProgress) return [];
  return [...new Set(tools)]
    .filter((id) => !(id === "tech_pack" && techPackStage))
    .map((id) => {
      const tool = TOOLS[id];
      const href = tool.perProject
        ? tool.href(projectId)
        : tool.built
          ? `${tool.href(null)}?project=${encodeURIComponent(projectId)}`
          : tool.href(null);
      return { id, label: tool.built ? `Open ${tool.label}` : tool.label, href, comingSoon: !tool.built };
    });
}
