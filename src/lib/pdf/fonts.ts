import { Font } from "@react-pdf/renderer";
import { FALLBACK_FONTS } from "./faces";
import { breakParts } from "./layout";
import { PDF_FONTS } from "./theme";

// The PDFs' typefaces (docs/DESIGN_SYSTEM.md, Typography): Instrument Serif headlines,
// Hanken Grotesk for everything else, IBM Plex Mono only for measurements, hex values and
// sequence numbers, and the two faces only portfolio templates use, Bodoni Moda (Runway,
// Craft) and Space Grotesk (Zine, Swiss). Behind them, the Noto Sans fallbacks draw what the
// design faces lack (./faces.ts): signs such as ₹ and ½, and the Indian scripts. react-pdf
// embeds TrueType files, so these are the OFL static instances in public/fonts/pdf (its
// README gives the source and licenses); only the weights the documents use. react-pdf loads
// a file the first time a page uses it, so a fallback is fetched only for text that needs it.

export const FONT_FILES: readonly { family: string; file: string; fontWeight: number }[] = [
  { family: PDF_FONTS.serif, file: "InstrumentSerif-Regular.ttf", fontWeight: 400 },
  { family: PDF_FONTS.sans, file: "HankenGrotesk-Regular.ttf", fontWeight: 400 },
  { family: PDF_FONTS.sans, file: "HankenGrotesk-SemiBold.ttf", fontWeight: 600 },
  { family: PDF_FONTS.sans, file: "HankenGrotesk-Bold.ttf", fontWeight: 700 },
  { family: PDF_FONTS.mono, file: "IBMPlexMono-Regular.ttf", fontWeight: 400 },
  { family: PDF_FONTS.bodoni, file: "BodoniModa-Medium.ttf", fontWeight: 500 },
  { family: PDF_FONTS.space, file: "SpaceGrotesk-Bold.ttf", fontWeight: 700 },
  { family: FALLBACK_FONTS.latin, file: "NotoSans-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.devanagari, file: "NotoSansDevanagari-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.bengali, file: "NotoSansBengali-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.gurmukhi, file: "NotoSansGurmukhi-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.gujarati, file: "NotoSansGujarati-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.oriya, file: "NotoSansOriya-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.tamil, file: "NotoSansTamil-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.telugu, file: "NotoSansTelugu-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.kannada, file: "NotoSansKannada-Regular.ttf", fontWeight: 400 },
  { family: FALLBACK_FONTS.malayalam, file: "NotoSansMalayalam-Regular.ttf", fontWeight: 400 },
];

/**
 * Where a word may break across lines (./layout.ts, breakParts): a word that fits keeps
 * whole, and type is set without hyphens. A long unbroken string (a URL, a supplier's code)
 * breaks at its punctuation or, in a long run of letters and digits, anywhere. Each break is
 * an empty part between two pieces: react-pdf reads it as a space of no width, so the line
 * breaks there with nothing added, where a hyphenation break would print a hyphen into the
 * URL.
 */
export function wordBreaks(word: string): string[] {
  return breakParts(word).flatMap((part, index) => (index === 0 ? [part] : ["", part]));
}

let registeredFrom: string | null = null;

/**
 * Registers the fonts with react-pdf, once. `base` is where the files are: the site's
 * /fonts/pdf/ URL in the browser, the folder on disk in tests.
 */
export function registerPdfFonts(base: string): void {
  if (registeredFrom === base) return;
  registeredFrom = base;
  const root = base.endsWith("/") ? base : `${base}/`;
  for (const family of new Set(FONT_FILES.map((font) => font.family))) {
    Font.register({
      family,
      fonts: FONT_FILES.filter((font) => font.family === family).map((font) => ({
        src: `${root}${font.file}`,
        fontWeight: font.fontWeight,
      })),
    });
  }
  Font.registerHyphenationCallback(wordBreaks);
}
