import { FASHION_DESIGN_STAGES, GENERAL_STAGES, TEXTILE_DESIGN_STAGES } from "@/lib/disciplines";
import type { CapabilityId } from "@/lib/ai/types";

// What the drawer offers in each stage (docs/BRANCH_AI_PLAN.md §3 and §7.2; docs/SCREENS.md
// §13): the stage template's capabilities, and writing help everywhere, each as a tab with a
// one-line description in plain words. A stage of any discipline with the same key offers the
// same; a stage the student added offers writing help. Capabilities whose screens are still
// to come (the range critic, the technical checker) are listed and say so.

export interface CapabilityCopy {
  /** The tab: "Decode brief", "Writing help". */
  tab: string;
  /** One line, plain words. */
  description: string;
  /** Whether the drawer can run it yet. */
  ready: boolean;
}

export const CAPABILITY_COPY: Record<CapabilityId, CapabilityCopy> = {
  brief_decoder: {
    tab: "Decode brief",
    description: "Decode the brief: list what the jury expects and plan back from the jury date.",
    ready: true,
  },
  writing: {
    tab: "Writing help",
    description: "Draft a concept note, statement, caption or bio from your own notes, in your words, for you to edit.",
    ready: true,
  },
  mock_jury: {
    tab: "Mock jury",
    description: "Practise for your jury: questions from your own project, easiest first, with short feedback on what you answer.",
    ready: true,
  },
  research_partner: {
    tab: "Research",
    description: "Ask about a craft, a technique or a reference and get sources, or find themes across your saved references.",
    ready: true,
  },
  provocations: {
    tab: "Provocations",
    description: "Questions and constraints that push your own thinking at this stage, from your references. Never designs.",
    ready: true,
  },
  range_critic: {
    tab: "Range critic",
    description: "Reads your range plan and asks about cohesion, gaps, color and proportion. It never redraws a look.",
    ready: true,
  },
  technical_checker: {
    tab: "Technical check",
    description: "Explains Notch's checks of your tech pack or repeat and catches what the rules miss, such as notes that contradict a flat.",
    ready: true,
  },
  palette_suggestions: {
    tab: "Palettes",
    description: "Suggests palettes for your colorways from the colors of your own references. Palettes only.",
    ready: true,
  },
};

const TEMPLATES = [TEXTILE_DESIGN_STAGES, FASHION_DESIGN_STAGES, GENERAL_STAGES];

/** The stage's capabilities in the template's order, writing help included once. */
export function stageCapabilities(stageKey: string): CapabilityId[] {
  const offered: CapabilityId[] = [];
  for (const template of TEMPLATES) {
    for (const stage of template) {
      if (stage.key !== stageKey) continue;
      for (const id of stage.assistant) if (!offered.includes(id)) offered.push(id);
    }
  }
  if (!offered.includes("writing")) offered.push("writing");
  return offered;
}
