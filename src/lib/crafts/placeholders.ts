// The placeholder rule for craft studies (docs/mockups/README-v2.md, lines 47-50: "Craft
// studies never invent motif meanings or process details: placeholders show [as told by the
// artisan] until the student writes them"; docs/SCREENS.md §19, line 263: "Placeholders stay
// placeholders: [Artisan name], [as told by the artisan], [date]"). A field still holding a
// placeholder, or empty, is unfilled, and an unfilled field that would show publicly blocks
// publishing (checks.ts).
//
// The rule for students is short: square brackets mark text still to write. Any bracketed
// words count, not only the placeholders below, so a placeholder edited half way ("[Notes:
// which blocks]" with a sentence after it) still blocks, and so does a lone "[" or "]" left
// when a student types over a placeholder and loses one bracket. Empty brackets ("[]", "[ ]")
// count too. Citation numbers ("[1]", "[2, 3]", "[4-6]") and "[sic]" are not placeholders. A
// student's own aside goes in round brackets.

/** The placeholders the mockup writes (CraftDoc.dc.html:33, 47-51, 57-59, 65). */
export const PLACEHOLDER = {
  artisanName: "[Artisan name]",
  meaning: "[as told by the artisan]",
  date: "[date]",
  stepNotes: "[Notes from the visit, as the artisans explained it]",
} as const;

/**
 * What a student can write when the artisans did not share a motif's meaning. Honest and
 * complete, so it never pushes anyone to invent one.
 */
export const MEANING_NOT_SHARED = "The artisans did not share a meaning for this motif.";

/** A pair of square brackets with no bracket inside: "[date]", "[Notes: which blocks]", "[]". */
const BRACKETED = /\[[^[\]]*\]/g;
/** Not placeholders: citations ("[1]", "[2, 3]", "[4-6]"), which need a digit, and "[sic]". */
const NOT_PLACEHOLDER = /^\[\s*(?:\d+(?:\s*[,–-]\s*\d+)*|sic)\s*\]$/i;

/**
 * The bracketed placeholders in a text, in order, pairs only: "[date]", "[Notes: which
 * blocks]". A lone bracket is not in this list (findPlaceholders has it).
 */
export function bracketedPlaceholders(text: string | null | undefined): string[] {
  if (!text) return [];
  return (text.match(BRACKETED) ?? []).filter((match) => !NOT_PLACEHOLDER.test(match));
}

/**
 * Every placeholder in a text, in order: bracketed ones ("[date]"), and for a lone bracket the
 * text it marks, from a lone "[" to the end of its line ("[Notes: which blocks. Three
 * blocks.") or from the start of its line to a lone "]".
 */
export function findPlaceholders(text: string | null | undefined): string[] {
  if (!text) return [];
  const found: { at: number; text: string }[] = [];
  // Mask every bracket pair (citations too), so only lone brackets are left to find.
  const masked = text.replace(BRACKETED, (match: string, at: number) => {
    if (!NOT_PLACEHOLDER.test(match)) found.push({ at, text: match });
    return "\u0000".repeat(match.length);
  });
  const isStop = (char: string) => char === "\n" || char === "[" || char === "]";
  for (let i = 0; i < masked.length; i += 1) {
    if (masked[i] === "[") {
      let end = i + 1;
      while (end < text.length && !isStop(text[end])) end += 1;
      found.push({ at: i, text: text.slice(i, end) });
    } else if (masked[i] === "]") {
      let start = i;
      while (start > 0 && !isStop(text[start - 1])) start -= 1;
      found.push({ at: start, text: text.slice(start, i + 1) });
    }
  }
  return found.sort((a, b) => a.at - b.at).map((placeholder) => placeholder.text);
}

/** Empty, only spaces, or still holding a placeholder or a lone bracket. */
export function isUnfilled(text: string | null | undefined): boolean {
  return !text || text.trim() === "" || findPlaceholders(text).length > 0;
}

/**
 * Whether the student has written something of their own beside the placeholders: "[Notes:
 * which blocks] Teak blocks." has, "[Notes: which blocks]" has not. A lone bracket is taken
 * out, not the text after it, so text typed over a placeholder counts as written.
 */
export function hasOwnText(text: string | null | undefined): boolean {
  if (!text) return false;
  let rest = text;
  for (const placeholder of bracketedPlaceholders(text)) rest = rest.replace(placeholder, " ");
  return /[\p{L}\p{N}]/u.test(rest.replace(/[[\]]/g, " "));
}

/** The text to show in the Studio: what the student wrote, else the placeholder. */
export function shownOr(text: string | null | undefined, placeholder: string): string {
  return text && text.trim() !== "" ? text : placeholder;
}
