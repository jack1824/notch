import type { StageTemplate } from "./types";

// Fashion Design: the stage template from docs/BRANCH_AI_PLAN.md §3 (keys, labels, tools and
// assistant capabilities exactly as its table). Hints and starting checklists are ours,
// written in the Workbench's voice. Print Studio is added to Final looks, as it is a shared
// tool in the Fashion Design sidebar (StudioNav.dc.html).

export const FASHION_DESIGN_STAGES: readonly StageTemplate[] = [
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
    label: "Research",
    hint: "Gather references from archives, the street and the market. Keep what you would cite.",
    defaultChecklist: ["Visual references", "Market and archive research", "Research summary"],
    tools: ["research_boards"],
    assistant: ["research_partner"],
  },
  {
    key: "concept",
    label: "Concept and mood",
    hint: "Say what the collection is about, pick the images that set its mood and name its palette.",
    defaultChecklist: ["Concept statement", "Mood board", "A named palette"],
    tools: ["research_boards"],
    assistant: ["provocations", "writing"],
    showsPalette: true,
  },
  {
    key: "ideation",
    label: "Ideation sketches",
    hint: "Sketch widely before you choose. Try silhouettes, proportions and details on the figure.",
    defaultChecklist: ["Ideation sketches", "Silhouette explorations", "Review with your mentor"],
    tools: ["croqui_library"],
    assistant: ["provocations"],
  },
  {
    key: "range",
    label: "Range plan",
    hint: "Plan every look and slot, then check the balance of lengths, colors and pieces.",
    defaultChecklist: ["A look for every slot", "Balanced lengths and colors", "Range plan approved"],
    tools: ["range_planner", "lineup"],
    assistant: ["range_critic"],
  },
  {
    key: "materials",
    label: "Fabric and trims",
    hint: "Source the fabrics and trims for each look and note the supplier, price and quantity.",
    defaultChecklist: ["Fabric swatches", "Trims and notions", "Supplier and cost notes"],
    tools: ["materials_tracker"],
    assistant: [],
  },
  {
    key: "fit",
    label: "Pattern, toile and fit",
    hint: "Cut the patterns, sew the toiles and log every fitting until the fit is right.",
    defaultChecklist: ["First toile", "Fit notes for each look", "Final patterns"],
    tools: ["fit_log"],
    assistant: [],
  },
  {
    key: "techpack",
    label: "Tech pack",
    hint: "Draw the flats and fill in the measurements, then add the bill of materials and construction details.",
    defaultChecklist: ["Front and back flats", "Measurement chart", "Bill of materials", "Construction details"],
    tools: ["tech_pack"],
    assistant: ["technical_checker"],
  },
  {
    key: "final",
    label: "Final looks",
    hint: "Add photos from your shoot. Publishing turns every stage into a chapter of your portfolio page.",
    defaultChecklist: ["Photos of every look", "A hero photo", "A caption for each look"],
    tools: ["portfolio_generator", "motion_ad", "print_studio"],
    assistant: ["writing", "mock_jury"],
  },
];
