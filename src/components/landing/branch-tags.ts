// The hang tags of the landing page's "Built per branch" section (docs/mockups/landing.html,
// :398-435): two branch rows, five tool tags each. Copy is exact. Each tag names the mini
// visual it carries; HangTag draws it.

export type HangTagVisual =
  | "repeat"
  | "colorway"
  | "weave"
  | "sample"
  | "craft"
  | "range"
  | "fit"
  | "techpack"
  | "lineup"
  | "fabric";

export interface HangTagData {
  /** "T-01", set in mono above the name. */
  no: string;
  name: string;
  /** The mono spec line under the name. */
  spec: string;
  visual: HangTagVisual;
}

export interface BranchRow {
  /** The mono label over the heading. */
  label: string;
  title: string;
  /** The indigo link at the right of the head, to a section further down the page. */
  go: { href: string; label: string };
  /** aria-label of the tag list. */
  listLabel: string;
  tags: readonly HangTagData[];
}

/** Resting angle of the tag at each position on the thread, in degrees (landing.html:743). */
export const TAG_REST = [-2.5, 1.8, -1.2, 2.4, -1.8] as const;

export function tagRest(index: number): number {
  return TAG_REST[index % TAG_REST.length];
}

export const BRANCH_ROWS: readonly BranchRow[] = [
  {
    label: "Textile Design",
    title: "Repeats, weaves and every sample you've made",
    go: { href: "#repeat", label: "Try the Repeat Maker below" },
    listLabel: "Textile Design tools",
    tags: [
      { no: "T-01", name: "Repeat Maker", spec: "straight, half-drop, brick, mirror", visual: "repeat" },
      { no: "T-02", name: "Colorway Studio", spec: "8 recolors at once", visual: "colorway" },
      { no: "T-03", name: "Weave Draft Studio", spec: "drawdown, WIF export", visual: "weave" },
      { no: "T-04", name: "Sample Log", spec: "count, GSM, dye recipe", visual: "sample" },
      { no: "T-05", name: "Craft studies", spec: "with artisan consent", visual: "craft" },
    ],
  },
  {
    label: "Fashion Design",
    title: "Ranges that hang together, fittings you can prove",
    go: { href: "#assistant", label: "See the Assistant" },
    listLabel: "Fashion Design tools",
    tags: [
      { no: "F-01", name: "Range Planner", spec: "gaps and repetition, flagged", visual: "range" },
      { no: "F-02", name: "Fit Log", spec: "fit 1 to final, side by side", visual: "fit" },
      { no: "F-03", name: "Tech pack builder", spec: "graded, factory-ready PDF", visual: "techpack" },
      { no: "F-04", name: "Line-ups and croquis", spec: "aligned in seconds", visual: "lineup" },
      { no: "F-05", name: "Fabric and trims", spec: "cost per look", visual: "fabric" },
    ],
  },
];
