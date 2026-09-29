import type { CSSProperties } from "react";
import { Bodoni_Moda, Space_Grotesk } from "next/font/google";
import type { TemplateFont } from "@/lib/templates";

// The two typefaces that only portfolio templates use (src/lib/templates.ts): Bodoni Moda for
// Runway and Craft, Space Grotesk for Zine and Swiss (Generator.dc.html:81-86). They are page
// styles for the student's work, not Notch UI, so they load here, on the generator only, as
// CSS variables set on the generator's root. The three UI families load globally in
// src/app/layout.tsx.

const bodoniModa = Bodoni_Moda({
  weight: "500",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-bodoni-moda",
});

const spaceGrotesk = Space_Grotesk({
  weight: ["500", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
});

/** Put on the element that holds the preview and the picker, so both can reach the faces. */
export const templateFontVariables = `${bodoniModa.variable} ${spaceGrotesk.variable}`;

/**
 * How a template's title face is applied: a class for the global UI families, an inline
 * family (with the mockup's fallbacks) for the two template-only ones.
 */
export function templateFont(font: TemplateFont): { className?: string; style?: CSSProperties } {
  switch (font) {
    case "serif":
      return { className: "font-serif" };
    case "mono":
      return { className: "font-mono" };
    case "bodoni":
      return { style: { fontFamily: "var(--font-bodoni-moda), Georgia, serif" } };
    case "space":
      return { style: { fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" } };
  }
}
