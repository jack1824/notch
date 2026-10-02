import { createContext, useContext } from "react";
import { PDF_FONTS } from "./theme";

// Which faces draw a PDF's text. The five design faces (./theme.ts) are Latin only, and some
// lack common signs: Hanken Grotesk has no ₹, Instrument Serif no ½ or ±, none of them an
// Indian script. A character a face lacks is drawn by the next family in its stack: the
// Noto Sans face of its script, then Noto Sans (₹, ½, ±, IAST letters such as ṇ), then IBM
// Plex Mono (arrows). Without them react-pdf falls back to Helvetica, which prints such a
// character as a wrong glyph, so "₹180" or "खादी" would come out as garbage in a document a
// student sends to a factory or a jury.
//
// A stack only names the fallbacks the document's text needs (fallbackFamilies), because
// react-pdf fetches every family a stack names: a PDF in plain English loads none of them.

/** The fallback families, as registered with react-pdf (./fonts.ts). */
export const FALLBACK_FONTS = {
  latin: "Noto Sans",
  devanagari: "Noto Sans Devanagari",
  bengali: "Noto Sans Bengali",
  gurmukhi: "Noto Sans Gurmukhi",
  gujarati: "Noto Sans Gujarati",
  oriya: "Noto Sans Oriya",
  tamil: "Noto Sans Tamil",
  telugu: "Noto Sans Telugu",
  kannada: "Noto Sans Kannada",
  malayalam: "Noto Sans Malayalam",
} as const;

/** The Indian scripts, by their Unicode blocks. */
const SCRIPTS: readonly { family: string; pattern: RegExp }[] = [
  { family: FALLBACK_FONTS.devanagari, pattern: /[ऀ-ॿ꣠-ꣿ]/ },
  { family: FALLBACK_FONTS.bengali, pattern: /[ঀ-৿]/ },
  { family: FALLBACK_FONTS.gurmukhi, pattern: /[਀-੿]/ },
  { family: FALLBACK_FONTS.gujarati, pattern: /[઀-૿]/ },
  { family: FALLBACK_FONTS.oriya, pattern: /[଀-୿]/ },
  { family: FALLBACK_FONTS.tamil, pattern: /[஀-௿]/ },
  { family: FALLBACK_FONTS.telugu, pattern: /[ఀ-౿]/ },
  { family: FALLBACK_FONTS.kannada, pattern: /[ಀ-೿]/ },
  { family: FALLBACK_FONTS.malayalam, pattern: /[ഀ-ൿ]/ },
];

/**
 * Characters every design face draws (checked with fontkit on the files in public/fonts/pdf):
 * ASCII, the Latin-1 letters and most of its signs, the typographic quotes and dashes, the
 * bullet, the ellipsis, the per mille sign, the euro and the trademark sign.
 */
const DRAWN_BY_ALL =
  /[\s\x20-\x7E -£¥§-«®-°´¶-¸º»¿-ÿ–—‘-‚“-„•…‰‹›€™]/;

/**
 * The fallback families `text` needs, in the order a stack tries them: the face of each
 * Indian script it uses, then Noto Sans when it has any other character a design face may
 * lack. Empty for text every design face draws.
 */
export function fallbackFamilies(text: string): string[] {
  const scripts = SCRIPTS.filter((script) => script.pattern.test(text));
  let other = false;
  for (const char of text) {
    if (DRAWN_BY_ALL.test(char) || scripts.some((script) => script.pattern.test(char))) continue;
    other = true;
    break;
  }
  return [...scripts.map((script) => script.family), ...(other ? [FALLBACK_FONTS.latin] : [])];
}

/** A face's stack: the design face first, then its fallbacks. What a style's fontFamily takes. */
export type FontStack = string[];

export interface PdfFaces {
  sans: FontStack;
  serif: FontStack;
  mono: FontStack;
  bodoni: FontStack;
  space: FontStack;
}

/**
 * The documents' stacks with `fallbacks` (from fallbackFamilies) behind each design face.
 * When Noto Sans is among them, IBM Plex Mono comes last in the other stacks: it draws the
 * arrows (→) Noto Sans lacks.
 */
export function pdfFaces(fallbacks: readonly string[]): PdfFaces {
  const arrows = fallbacks.includes(FALLBACK_FONTS.latin) ? [PDF_FONTS.mono] : [];
  const stack = (face: string): FontStack => [face, ...fallbacks, ...(face === PDF_FONTS.mono ? [] : arrows)];
  return {
    sans: stack(PDF_FONTS.sans),
    serif: stack(PDF_FONTS.serif),
    mono: stack(PDF_FONTS.mono),
    bodoni: stack(PDF_FONTS.bodoni),
    space: stack(PDF_FONTS.space),
  };
}

/**
 * Pictographs a PDF face draws (© ® ™ in every design face, ↔ ↩ in IBM Plex Mono, ❌ in Noto
 * Sans); every other emoji has no face to draw it.
 */
const DRAWN_PICTOGRAPHS = "©®‼⁉™ℹ↔↕↖↗↘↙↩↪❌";
const PICTOGRAPH = String.raw`(?![${DRAWN_PICTOGRAPHS}])\p{Extended_Pictographic}`;
/** Variation selectors, the keycap mark, skin tones and tag characters. */
const EMOJI_PART = String.raw`[\u{FE0E}\u{FE0F}\u{20E3}\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]`;
/** An emoji: a pictograph with its parts, joined ones (ZWJ sequences), a flag, or a stray part. */
const EMOJI = String.raw`(?:${PICTOGRAPH}${EMOJI_PART}*(?:\u200D${PICTOGRAPH}${EMOJI_PART}*)*|[\u{1F1E6}-\u{1F1FF}]+|${EMOJI_PART}+)`;
const EMOJI_RUN = new RegExp(String.raw`( ?)(?:${EMOJI})+( ?)`, "gu");

/**
 * Text as the PDF can print it: without emoji, which no PDF face draws (react-pdf would print
 * each as a wrong Helvetica glyph). A space either side of a removed emoji closes up to one.
 * Everything else, the Indian scripts included, is left as it is.
 */
export function printable(text: string): string {
  if (!/[\p{Extended_Pictographic}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/u.test(text)) return text;
  return text
    .replace(EMOJI_RUN, (_, before: string, after: string) => (before && after ? " " : before + after))
    .replace(/^ +| +$/gm, "");
}

/** Every string in a view or a pack made printable (ids and file paths have no emoji, so they keep). */
export function printableContent<T>(value: T): T {
  if (typeof value === "string") return printable(value) as T;
  if (Array.isArray(value)) return value.map((item) => printableContent(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, printableContent(item)])) as T;
  }
  return value;
}

/** The stacks for a document, from all of its text (the view as JSON is enough: ids and URLs are ASCII). */
export function facesFor(content: unknown): PdfFaces {
  return pdfFaces(fallbackFamilies(JSON.stringify(content) ?? ""));
}

/** The document's stacks, provided by the document and read by its parts. */
export const FacesContext = createContext<PdfFaces>(pdfFaces([]));

export function useFaces(): PdfFaces {
  return useContext(FacesContext);
}
