import { contrastRatio, relativeLuminance } from "@/lib/color";
import { mixHex } from "@/lib/pdf/layout";
import { titleWeight, type PortfolioTemplate, type TemplateFont } from "@/lib/templates";
import type { Hex, TemplateId } from "@/lib/types";

// The portfolio generator's template on the public project page (docs/plans/round3/m7.md,
// Part A): a set of CSS variables scoped to the page's PortfolioShell, so every token the page
// already uses (portfolio, paper-2, ink, ink-2, chalk, lines, indigo) takes the template's
// colors, the serif headings take its face, weight and size, and the chapters take its picture
// side, with no component knowing which template it is in. The rules mirror what the project
// PDF takes from a template (src/lib/pdf/ProjectDocument.tsx and layout.ts), so the page and
// its PDF agree. Editorial has no look: it is the approved page (Portfolio.dc.html), and keeps
// the student's light or dark portfolio theme.

/** How a chapter sets its pictures: beside the text, beside it on the other side, or in a line-up under it. */
export type ChapterLayout = "beside" | "beside-reverse" | "lineup";

export interface TemplateLook {
  id: TemplateId;
  theme: "light" | "dark";
  background: Hex;
  /** The token values the shell's subtree takes (`--ink`, `--portfolio`, `--text-60`...). */
  vars: Record<`--${string}`, string>;
  headingWeight: number;
  layout: ChapterLayout;
}

/** The soft field a stored photo or a cut-out sits on in this template: 6% of the text color into the page. */
export function templateField(template: PortfolioTemplate): Hex {
  return mixHex(template.foreground, template.background, 0.94);
}

// The two indigos of the design system, light and dark (tokens.css): whichever reads better on
// the template's page, with its hover.
const INDIGO = { light: "#2E3A87", dark: "#9AA6F2" } as const satisfies Record<string, Hex>;
const INDIGO_HOVER = { light: "#1E2766", dark: "#BAC2F6" } as const satisfies Record<string, Hex>;
const ON_INDIGO = { light: "#FFFFFF", dark: "#15161C" } as const satisfies Record<string, Hex>;

/** Text contrast the derived greys keep on the page (a little over AA's 4.5, for rounding). */
const GREY_CONTRAST = 4.6;

/** The heading sizes the portfolio shell uses (name 48/88, project title 30/60, chapter 28/40, "More work" 28/44). */
const HEADING_SIZES = [28, 30, 34, 40, 44, 48, 60, 88] as const;

/** The preview page's title size every template's is measured against (Editorial's). */
const BASE_TITLE = 44;

/** The face the serif headings take: a CSS variable the page already has (or the template fonts add). */
const HEADING_FACE: Record<TemplateFont, string | null> = {
  serif: null,
  bodoni: "var(--font-bodoni-moda)",
  space: "var(--font-space-grotesk)",
  mono: "var(--font-plex-mono)",
};

/** The text color mixed toward the page by the largest share up to `max` that keeps it readable. */
function readableMix(foreground: Hex, background: Hex, max: number): Hex {
  for (let share = Math.round(max * 100); share > 0; share--) {
    const color = mixHex(foreground, background, share / 100);
    if (contrastRatio(color, background) >= GREY_CONTRAST) return color;
  }
  return foreground;
}

export function chapterLayout(template: PortfolioTemplate): ChapterLayout {
  if (template.direction === "column") return "lineup";
  return template.direction === "row-reverse" ? "beside-reverse" : "beside";
}

/** A heading size on a template's scale (its preview title size against Editorial's 44). */
export function scaledSize(size: number, template: PortfolioTemplate): number {
  return Math.round((size * template.titleSize) / BASE_TITLE);
}

/** null for Editorial: the approved Portfolio.dc.html page, untouched (it keeps the student's light/dark theme). */
export function templateLook(template: PortfolioTemplate): TemplateLook | null {
  if (template.id === "editorial") return null;
  const { background, foreground } = template;
  const theme = relativeLuminance(background) < 0.2 ? "dark" : "light";
  const tone = contrastRatio(INDIGO.light, background) >= contrastRatio(INDIGO.dark, background) ? "light" : "dark";
  const field = templateField(template);
  const vars: TemplateLook["vars"] = {
    "--portfolio": background,
    "--paper": background,
    "--paper-2": field,
    "--card": field,
    "--ink": foreground,
    "--ink-2": readableMix(foreground, background, 0.22),
    "--chalk": readableMix(foreground, background, 0.33),
    "--line": mixHex(foreground, background, 0.78),
    "--line-soft": mixHex(foreground, background, 0.86),
    "--indigo": INDIGO[tone],
    "--indigo-hover": INDIGO_HOVER[tone],
    "--indigo-soft": mixHex(INDIGO[tone], background, 0.84),
    "--focus": INDIGO[tone],
    "--on-ink": background,
    "--on-indigo": ON_INDIGO[tone],
  };
  const face = HEADING_FACE[template.font];
  if (face) vars["--font-instrument-serif"] = face;
  for (const size of HEADING_SIZES) vars[`--text-${size}`] = `${scaledSize(size, template)}px`;
  return { id: template.id, theme, background, vars, headingWeight: titleWeight(template), layout: chapterLayout(template) };
}

/**
 * The <style> text for a non-Editorial project page. Every rule is scoped to
 * [data-template="<id>"] or :root:has([data-template="<id>"]); values come only from TEMPLATES
 * and what is derived from them. The root rule paints the canvas behind the page (overscroll,
 * scrollbars), which reads root-scope variables and so takes the color itself.
 */
export function templateSheet(look: TemplateLook): string {
  const scope = `[data-template="${look.id}"]`;
  const declarations = Object.entries(look.vars)
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  const rules = [
    `${scope}{${declarations}color-scheme:${look.theme};}`,
    `:root:has(${scope}){background-color:${look.background};color-scheme:${look.theme};}`,
  ];
  if (look.headingWeight !== 400) rules.push(`${scope} .font-serif{font-weight:${look.headingWeight};}`);
  return rules.join("\n");
}
