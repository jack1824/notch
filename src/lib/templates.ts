import type { Hex, TemplateId } from "./types";

// The eight portfolio templates (docs/SCREENS.md §8), moved from the script block of
// docs/mockups/Generator.dc.html:77-86 as the doc asks. Each is a page style for the
// student's work, not Notch UI, so its colors are template data (inline styles), and two
// templates use typefaces outside the three UI families: Bodoni Moda and Space Grotesk,
// loaded only where a template is drawn.

/** The title face: the three UI families plus the two template-only ones. */
export type TemplateFont = "serif" | "bodoni" | "space" | "mono";

/** How the small line above the title is set (Generator.dc.html:88). */
export type KickerStyle = "normal" | "mono" | "bold";

export interface PortfolioTemplate {
  id: TemplateId;
  name: string;
  /** Page background and text color. */
  background: Hex;
  foreground: Hex;
  font: TemplateFont;
  /** Title size in px on the 620 x 440 preview page. */
  titleSize: number;
  /**
   * Picture and text side by side ("row"), text first ("row-reverse"), or a run of full
   * height looks ("column"; the mockup previews it side by side).
   */
  direction: "row" | "row-reverse" | "column";
  kicker: KickerStyle;
  /** One line under the picker (Generator.dc.html:67). */
  description: string;
}

export const TEMPLATES: readonly PortfolioTemplate[] = [
  {
    id: "editorial",
    name: "Editorial",
    background: "#FFFFFF",
    foreground: "#17181F",
    font: "serif",
    titleSize: 44,
    direction: "row",
    kicker: "normal",
    description: "Magazine spreads with big serif titles and generous white space.",
  },
  {
    id: "atelier",
    name: "Atelier",
    background: "#EFF0EB",
    foreground: "#17181F",
    font: "serif",
    titleSize: 40,
    direction: "row",
    kicker: "mono",
    description: "Pattern paper, measurement notes and tech pack details beside the work.",
  },
  {
    id: "monochrome",
    name: "Monochrome",
    background: "#111114",
    foreground: "#EFF0EB",
    font: "serif",
    titleSize: 44,
    direction: "row",
    kicker: "normal",
    description: "Work on black. Good for evening wear and strong color.",
  },
  {
    id: "zine",
    name: "Zine",
    background: "#F2E94E",
    foreground: "#17181F",
    font: "space",
    titleSize: 46,
    direction: "row-reverse",
    kicker: "bold",
    description: "Loud, cut-and-paste energy for streetwear and experimental work.",
  },
  {
    id: "runway",
    name: "Runway",
    background: "#FFFFFF",
    foreground: "#17181F",
    font: "bodoni",
    titleSize: 38,
    direction: "column",
    kicker: "normal",
    description: "Full-height looks in sequence, like a show line-up.",
  },
  {
    id: "archive",
    name: "Archive",
    background: "#E9E4D8",
    foreground: "#2B2A26",
    font: "mono",
    titleSize: 26,
    direction: "row",
    kicker: "mono",
    description: "Catalogued like a museum record. Good for craft and research projects.",
  },
  {
    id: "swiss",
    name: "Swiss",
    background: "#FFFFFF",
    foreground: "#17181F",
    font: "space",
    titleSize: 40,
    direction: "row",
    kicker: "bold",
    description: "Strict grid, sans serif, no ornament.",
  },
  {
    id: "craft",
    name: "Craft",
    background: "#F1E7D6",
    foreground: "#3A2A1E",
    font: "bodoni",
    titleSize: 38,
    direction: "row-reverse",
    kicker: "normal",
    description: "Warm and textural for handloom, embroidery and natural dye work.",
  },
];

export function templateById(id: TemplateId): PortfolioTemplate {
  return TEMPLATES.find((template) => template.id === id) ?? TEMPLATES[0];
}

/**
 * The picker tile's bottom band (Generator.dc.html:97): the project's color, except on
 * Monochrome, where a dark grey keeps the tile reading as "work on black".
 */
export function templateBand(template: PortfolioTemplate, projectColor: Hex): Hex {
  return template.id === "monochrome" ? "#2A2B31" : projectColor;
}

/** Title weight: 700 for the bold (sans) templates, 500 for Bodoni (the weight loaded), else 400. */
export function titleWeight(template: PortfolioTemplate): number {
  if (template.kicker === "bold") return 700;
  if (template.font === "bodoni") return 500;
  return 400;
}
