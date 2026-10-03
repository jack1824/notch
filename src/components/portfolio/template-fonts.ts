import { Bodoni_Moda, Space_Grotesk } from "next/font/google";

// The two template-only typefaces (src/lib/templates.ts) for the public project page: Bodoni
// Moda (Runway, Craft) and Space Grotesk (Zine, Swiss), the same faces and weights the
// generator loads (src/components/studio/generator/fonts.ts). Declared here, with preload
// off, so an Editorial page, which never uses them, does not download them: the browser only
// fetches a face when a template's heading asks for it (template-look.ts).

const bodoniModa = Bodoni_Moda({
  weight: "500",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-bodoni-moda",
});

const spaceGrotesk = Space_Grotesk({
  weight: ["500", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-space-grotesk",
});

/** Put on the shell of a page that wears a template, so its headings can reach the faces. */
export const templateFontVariables = `${bodoniModa.variable} ${spaceGrotesk.variable}`;
