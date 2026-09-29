import type { StageTemplate } from "./types";

// Textile Design: the stage template from docs/BRANCH_AI_PLAN.md §3 (keys, labels, tools and
// assistant capabilities exactly as its table). "Application" keeps the plan's
// "(garment or product)" as its hint rather than in the label, as the Assistant mockup does.
// Hints and starting checklists are ours, written in the Workbench's voice.

export const TEXTILE_DESIGN_STAGES: readonly StageTemplate[] = [
  {
    key: "brief",
    label: "Brief",
    hint: "Read the brief closely, list what the jury expects, and take your questions to your faculty.",
    defaultChecklist: ["Brief read and understood", "Questions for your faculty", "Jury date in your calendar"],
    tools: [],
    assistant: ["brief_decoder"],
  },
  {
    key: "research",
    label: "Research and craft study",
    hint: "Visit the craft cluster, document the process with the artisans and credit them the way they ask.",
    defaultChecklist: ["Craft cluster visit", "Process documented with the artisans", "Research summary"],
    tools: ["craft_documenter", "research_boards"],
    assistant: ["research_partner"],
  },
  {
    key: "mood",
    label: "Mood and color",
    hint: "Pick the images that set the mood and lock a named palette of four or five colors.",
    defaultChecklist: ["Mood board", "A named palette", "Mentor review"],
    tools: ["research_boards"],
    assistant: ["provocations", "writing"],
    showsPalette: true,
  },
  {
    key: "motif",
    label: "Motif development",
    hint: "Trace motifs from what you found, then redraw them until they are your own.",
    defaultChecklist: ["Motifs traced", "Motifs redrawn as your own", "A motif chosen for development"],
    tools: ["motif_tracer"],
    assistant: ["provocations"],
  },
  {
    key: "develop",
    label: "Repeats, colorways and weaves",
    hint: "Put the motif into repeat, try it in colorways, and draft the weaves if the cloth is woven.",
    defaultChecklist: ["Repeats checked for print", "Colorways", "Weave drafts, if woven"],
    tools: ["repeat_maker", "colorway_studio", "weave_studio"],
    assistant: ["technical_checker"],
  },
  {
    key: "sampling",
    label: "Sampling",
    hint: "Print, dye or weave the samples, test them, and log each one with its recipe.",
    defaultChecklist: ["Printed or woven samples", "Dye and wash tests", "Samples logged"],
    tools: ["sample_log"],
    assistant: [],
  },
  {
    key: "application",
    label: "Application",
    hint: "Apply the fabric to a garment or a product, with a tech pack for the pieces you make.",
    defaultChecklist: ["Garment or product chosen", "Tech pack", "Print placement"],
    tools: ["tech_pack"],
    assistant: [],
  },
  {
    key: "final",
    label: "Final collection",
    hint: "Add photos of the finished pieces. Publishing turns every stage into a chapter of your portfolio page.",
    defaultChecklist: ["Photos of the final collection", "A hero photo", "Sample book and display"],
    tools: ["portfolio_generator", "motion_ad", "print_studio"],
    assistant: ["writing", "mock_jury"],
  },
];
