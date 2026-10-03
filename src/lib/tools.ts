import type { ToolId } from "./disciplines";
import type { UUID } from "./types";

// One registry for every tool (docs/SCREENS.md, "Rules for building from the v2 mockups"): the
// sidebar's branch and shared groups (StudioNav.dc.html), the tools a Workbench stage offers
// and the command bar all read it. Tools that are not built yet open a coming-soon page that
// says what they will do; `milestone` is where the plan builds them. Marked built with the
// toolkit's store foundation: the Repeat Maker, Colorway Studio, Weave Draft Studio, Sample
// Log, Craft studies, Print Studio, Range Planner, Fit Log and Fabric and trims (their pages
// arrive with the toolkit builders). Research boards, the Croqui library, Line-up and Motif
// Tracer stay coming soon; Line-up has its own coming-soon page beside the Range Planner
// (/studio/workbench/<id>/lineup) until the line-up is built.

export interface ToolInfo {
  id: ToolId;
  /** The name in the sidebar and on buttons, as the mockups write it. */
  label: string;
  /** The route. Project tools need a project id. */
  href: (projectId: UUID | null) => string;
  /** Whether the route needs a project (Range Planner, Fit Log, the tech pack builder). */
  perProject: boolean;
  /** Built and usable now. */
  built: boolean;
  /** Where docs/BUILD_PLAN.md builds it. */
  milestone: string;
  /** What it will do, for the coming-soon page. */
  description: string;
}

const project = (path: string) => (projectId: UUID | null) =>
  projectId ? `/studio/workbench/${projectId}/${path}` : "/studio/workbench";

export const TOOLS: Record<ToolId, ToolInfo> = {
  research_boards: {
    id: "research_boards",
    label: "Research boards",
    href: project("boards"),
    perProject: true,
    built: false,
    milestone: "N4",
    description: "Themed boards for a project, built from your Swatchbook on the cutting table.",
  },
  craft_documenter: {
    id: "craft_documenter",
    label: "Craft studies",
    href: () => "/studio/crafts",
    perProject: false,
    built: true,
    milestone: "N5",
    description:
      "Document a craft cluster visit: the artisans and how they want to be credited, each step of the process, the tools and the motifs, in their words.",
  },
  croqui_library: {
    id: "croqui_library",
    label: "Croqui library",
    href: () => "/studio/tools/croquis",
    perProject: false,
    built: false,
    milestone: "N4",
    description: "Figure templates in several poses and body types, to print or draw over, and boards for your illustrations.",
  },
  range_planner: {
    id: "range_planner",
    label: "Range Planner",
    href: project("range"),
    perProject: true,
    built: true,
    milestone: "N4",
    description:
      "Plan every look slot by slot, and see at a glance where lengths, colors or pieces repeat and where the range has gaps.",
  },
  lineup: {
    id: "lineup",
    label: "Line-up",
    href: project("lineup"),
    perProject: true,
    built: false,
    milestone: "N4",
    description: "Turn your range plan's illustrations into a clean line-up, aligned and labeled, ready to print at A3.",
  },
  materials_tracker: {
    id: "materials_tracker",
    label: "Fabric and trims",
    href: project("materials"),
    perProject: true,
    built: true,
    milestone: "N4",
    description: "Every fabric and trim with its supplier, price and quantity per look, totalled for the collection.",
  },
  fit_log: {
    id: "fit_log",
    label: "Fit Log",
    href: project("fit"),
    perProject: true,
    built: true,
    milestone: "N4",
    description: "Log each fitting with photos, issues and changes, and compare fittings side by side.",
  },
  tech_pack: {
    id: "tech_pack",
    label: "Tech pack builder",
    href: (projectId) => (projectId ? `/studio/tools/tech-pack/${projectId}` : "/studio/workbench"),
    perProject: true,
    built: true,
    milestone: "M3",
    description: "Flats, measurements and a bill of materials for a factory.",
  },
  motif_tracer: {
    id: "motif_tracer",
    label: "Motif Tracer",
    href: () => "/studio/tools/motif-tracer",
    perProject: false,
    built: false,
    milestone: "N5",
    description: "Photograph a motif, straighten and clean it, and turn it into a vector you can redraw and repeat.",
  },
  repeat_maker: {
    id: "repeat_maker",
    label: "Repeat Maker",
    href: () => "/studio/tools/repeat-maker",
    perProject: false,
    built: true,
    milestone: "N2",
    description:
      "Put a motif into repeat, straight, half-drop, brick or mirror, at its real size in centimetres, with a print check before you export.",
  },
  colorway_studio: {
    id: "colorway_studio",
    label: "Colorway Studio",
    href: () => "/studio/tools/colorways",
    perProject: false,
    built: true,
    milestone: "N2",
    description: "Recolor a print into six or eight colorways from your palettes, lock the ones you like, and export a colorway sheet.",
  },
  weave_studio: {
    id: "weave_studio",
    label: "Weave Draft Studio",
    href: () => "/studio/tools/weave-studio",
    perProject: false,
    built: true,
    milestone: "N5",
    description: "Draft a weave on threading, tie-up and treadling, see the drawdown live, and export it for loom software.",
  },
  sample_log: {
    id: "sample_log",
    label: "Sample Log",
    href: () => "/studio/samples",
    perProject: false,
    built: true,
    milestone: "N2",
    description: "Every physical sample you make, with its fibre, dye recipe and wash tests, building into a library over four years.",
  },
  portfolio_generator: {
    id: "portfolio_generator",
    label: "Portfolio generator",
    href: () => "/studio/tools/portfolio-generator",
    perProject: false,
    built: true,
    milestone: "M3",
    description: "Lay out a project in one of eight templates.",
  },
  motion_ad: {
    id: "motion_ad",
    label: "3D motion ads",
    href: () => "/studio/tools/motion-ad",
    perProject: false,
    built: true,
    milestone: "M3",
    description: "Turn a garment photo into a short 9:16 motion ad.",
  },
  print_studio: {
    id: "print_studio",
    label: "Print Studio",
    // docs/SCREENS.md §26 wrote /studio/print; the toolkit plan builds it under /studio/tools.
    href: () => "/studio/tools/print-studio",
    perProject: false,
    built: true,
    milestone: "N6",
    description:
      "Check a file before it goes to the printer, export it at the right size, and send it to a print partner with the specs filled in.",
  },
};

/**
 * The tools every branch shares (docs/plans/round3/DECISIONS.md, "More shared tools", which
 * overrides StudioNav.dc.html's lists): the per-project ones (the tech pack builder, Fabric and
 * trims) open the active project, as the project switcher sets it.
 */
const SHARED_TOOLS: readonly ToolId[] = [
  "portfolio_generator",
  "motion_ad",
  "tech_pack",
  "materials_tracker",
  "sample_log",
  "craft_documenter",
  "print_studio",
];

/** Each branch's own tools, before the shared ones. */
const BRANCH_TOOLS: Record<string, { label: string; tools: readonly ToolId[] }> = {
  textile_design: { label: "Textile tools", tools: ["repeat_maker", "colorway_studio", "weave_studio"] },
  fashion_design: { label: "Fashion design tools", tools: ["range_planner", "fit_log"] },
};

/**
 * The sidebar's tool groups for a discipline: the branch's own tools, then the shared ones.
 * Branches without tools yet see only the shared group.
 */
export function sidebarTools(disciplineKey: string): { branch: ToolId[]; branchLabel: string | null; shared: ToolId[] } {
  const own = Object.hasOwn(BRANCH_TOOLS, disciplineKey) ? BRANCH_TOOLS[disciplineKey] : null;
  return { branch: own ? [...own.tools] : [], branchLabel: own?.label ?? null, shared: [...SHARED_TOOLS] };
}
