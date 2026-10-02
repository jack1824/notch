import type { Hex } from "../types";

// What the PDFs are drawn with. react-pdf cannot read CSS variables, so the Notch tokens the
// tech pack uses are copied here from src/styles/tokens.css (light values: a PDF is printed
// on paper, so it never follows a dark theme). The project PDF takes its colors from the
// student's template (src/lib/templates.ts) instead, as the generator preview does.

export const PDF_COLORS = {
  /** The page: white paper, so a printed tech pack spends no ink on a tint. */
  page: "#FFFFFF",
  card: "#F7F7F4",
  board: "#F4F5F0",
  ink: "#17181F",
  ink2: "#4A4D57",
  chalk: "#62656F",
  line: "#C9CBC3",
  lineSoft: "#DADBD5",
  indigo: "#2E3A87",
  indigoSoft: "#DCDFEE",
  /** The panel behind the tech pack flat in the project PDF (Portfolio.dc.html:83). */
  lookTile: "#1E1F26",
  /** Light lines on the look tile (Portfolio.dc.html:84). */
  lookLine: "#EFF0EB",
  white: "#FFFFFF",
} as const satisfies Record<string, Hex>;

/** Pattern-paper dots, rgb(46 58 135 / .2) every 22 (DESIGN_SYSTEM.md, Atelier motifs). */
export const DOT = { color: PDF_COLORS.indigo, opacity: 0.2, step: 16.5, radius: 0.75 } as const;

/** Font families as registered with react-pdf (src/lib/pdf/fonts.ts). */
export const PDF_FONTS = {
  serif: "Instrument Serif",
  sans: "Hanken Grotesk",
  mono: "IBM Plex Mono",
  bodoni: "Bodoni Moda",
  space: "Space Grotesk",
} as const;

/** A4 in points. The project PDF is landscape (SCREENS.md §8); so is the tech pack. */
export const A4_LANDSCAPE = { width: 841.89, height: 595.28 } as const;
