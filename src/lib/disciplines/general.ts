import type { StageTemplate } from "./types";

// The general template: the seven stages of the original mockups (Workbench.dc.html,
// Portfolio.dc.html). Used by branches that do not have their own template yet (knitwear,
// accessory and the others in BRANCH_AI_PLAN.md), so their projects still work.

export const GENERAL_STAGES: readonly StageTemplate[] = [
  {
    key: "brief",
    label: "Brief",
    hint: "Say what the project sets out to do and who it is for, then take it to your mentor.",
    defaultChecklist: ["Project statement", "Who it is for", "Mentor sign-off"],
    tools: [],
    assistant: ["brief_decoder"],
  },
  {
    key: "research",
    label: "Research",
    hint: "Gather references from climate, craft, archives and the street. Keep what you would cite.",
    defaultChecklist: ["Visual references", "Craft and material notes", "Research summary"],
    tools: ["research_boards"],
    assistant: ["research_partner"],
  },
  {
    key: "moodboard",
    label: "Mood board",
    hint: "Pick the images that set the mood and lock a named palette of four or five colors.",
    defaultChecklist: ["Mood board images", "A named palette", "Mentor review"],
    tools: ["research_boards"],
    assistant: ["provocations", "writing"],
    showsPalette: true,
  },
  {
    key: "sketches",
    label: "Sketches",
    hint: "Draw the line-up, then choose the looks you will make.",
    defaultChecklist: ["Line-up of all looks", "Choose the final looks", "Review with your mentor"],
    tools: [],
    assistant: ["provocations"],
  },
  {
    key: "fabric",
    label: "Fabric",
    hint: "Sample the fabric, test the dyes and prints, and note where each one comes from.",
    defaultChecklist: ["Fabric swatches", "Dye and print tests", "Supplier notes"],
    tools: [],
    assistant: [],
  },
  {
    key: "techpack",
    label: "Tech pack",
    hint: "Draw the flats and fill in the measurements, then add the bill of materials and print placement.",
    defaultChecklist: ["Front and back flats", "Measurement chart", "Bill of materials", "Print placement guide"],
    tools: ["tech_pack"],
    assistant: ["technical_checker"],
  },
  {
    key: "final",
    label: "Final looks",
    hint: "Add photos from your shoot. Publishing turns every stage into a chapter of your portfolio page.",
    defaultChecklist: ["Photos of every look", "A hero photo", "A caption for each look"],
    tools: ["portfolio_generator", "motion_ad"],
    assistant: ["writing", "mock_jury"],
  },
];
