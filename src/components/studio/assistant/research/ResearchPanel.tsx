"use client";

import { ResearchView } from "./ResearchView";
import { useResearchStream } from "./useResearchStream";

// The research agent's panel inside the Assistant drawer (docs/BRANCH_AI_PLAN.md §7.2,
// research_partner as a design research agent; the research judge report §1 and §6;
// Assistant.dc.html). The drawer renders <ResearchPanel projectId stage onClose /> for the
// Research tab. The question goes to POST /api/ai/research and comes back as a stream of
// progress, cards, the cited answer and places (useResearchStream); ResearchView lays it out.

export interface ResearchPanelProps {
  /** The project the research is for. */
  projectId: string;
  /** The stage key the drawer was opened from, or null. */
  stage: string | null;
  /** Closes the panel (back to the drawer's list of capabilities). */
  onClose?: () => void;
}

export function ResearchPanel({ projectId, stage }: ResearchPanelProps) {
  const stream = useResearchStream(projectId, stage);
  return <ResearchView stream={stream} projectId={projectId} stage={stage} />;
}
