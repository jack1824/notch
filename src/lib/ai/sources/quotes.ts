// Quote checks (docs/BRANCH_AI_PLAN.md §7.2): the model may quote a passage or a student's
// note, and code checks that the quote is really there before the student sees it. A
// matching quote does not prove the claim it is attached to, so the UI always shows the quote
// too; but a quote that is not in the text proves the claim is not from it.
//
// Comparison is forgiving about what copying text changes and strict about words:
// - Unicode compatibility forms (NFKC), so full-width letters and ligatures match;
// - case;
// - every run of whitespace, including no-break and zero-width spaces and line breaks;
// - curly and straight quotes and apostrophes, and every kind of dash;
// - punctuation in general, so "clay, lime" matches "clay lime";
// - a leading or trailing ellipsis, and quote marks around the whole quote.
// Words must match whole and in order: "the cloth" is not found in "the clothes", and an
// ellipsis in the middle (two pieces stitched together) fails. Letters and combining marks
// are kept, so Tamil and Devanagari quotes compare as written. The same rule as
// assistantInventions in src/lib/crafts/assistant.ts.

const ZERO_WIDTH = /[­​-‍⁠﻿]/g;
const SINGLE_QUOTES = /[‘’‚‛′`´]/g;
const DOUBLE_QUOTES = /[“”„‟″«»]/g;
const DASHES = /[‐-―−]/g;
/** Anything that is not a letter, a combining mark or a digit separates words. */
const NOT_WORD = /[^\p{L}\p{M}\p{N}]+/gu;
const ELLIPSIS = /…|\.{3,}/;

/** Lowercase words in order, single spaces: the form quotes are compared in. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(ZERO_WIDTH, "")
    .replace(SINGLE_QUOTES, "'")
    .replace(DOUBLE_QUOTES, '"')
    .replace(DASHES, "-")
    .toLowerCase()
    .replace(NOT_WORD, " ")
    .trim();
}

/** Words in a text, as quotes count them. */
export function wordsIn(text: string): number {
  const normalized = normalizeText(text);
  return normalized === "" ? 0 : normalized.split(" ").length;
}

export type QuoteResult =
  | { ok: true }
  | { ok: false; reason: "empty" | "too_short" | "stitched" | "not_found" };

export interface QuoteOptions {
  /** Fewer words than this cannot show where a claim came from ("the", "red"). Default 3. */
  minWords?: number;
}

/** Quote marks and ellipses around the whole quote are not part of it. */
function trimQuote(quote: string): string {
  let text = quote.trim();
  for (;;) {
    const next = text
      .replace(/^["'‘’“”«»]+|["'‘’“”«»]+$/g, "")
      .replace(/^(…|\.{3,})\s*|\s*(…|\.{3,})$/g, "")
      .trim();
    if (next === text) return text;
    text = next;
  }
}

/** Whether `quote` appears in `text`, word for word, after normalizing (see the file comment). */
export function checkQuote(quote: string, text: string, options: QuoteOptions = {}): QuoteResult {
  const minWords = options.minWords ?? 3;
  const trimmed = trimQuote(quote);
  if (normalizeText(trimmed) === "") return { ok: false, reason: "empty" };
  if (ELLIPSIS.test(trimmed)) return { ok: false, reason: "stitched" };
  if (wordsIn(trimmed) < minWords) return { ok: false, reason: "too_short" };
  const found = ` ${normalizeText(text)} `.includes(` ${normalizeText(trimmed)} `);
  return found ? { ok: true } : { ok: false, reason: "not_found" };
}

/** checkQuote as a yes or no. */
export function quoteIn(quote: string, text: string, options: QuoteOptions = {}): boolean {
  return checkQuote(quote, text, options).ok;
}

/** Whether a phrase (a name, a placeholder's words) appears whole in a text, after normalizing. */
export function containsPhrase(text: string, phrase: string): boolean {
  const needle = normalizeText(phrase);
  return needle !== "" && ` ${normalizeText(text)} `.includes(` ${needle} `);
}

/**
 * What is wrong with a quote, for a repair issue, naming where it should come from:
 * "is not word for word in S2: copy the words exactly".
 */
export function quoteProblem(result: QuoteResult, where: string, options: QuoteOptions = {}): string {
  if (result.ok) return `is in ${where}`;
  switch (result.reason) {
    case "empty":
      return `is empty: copy words from ${where}`;
    case "too_short":
      return `is too short to check: copy at least ${options.minWords ?? 3} words from ${where}`;
    case "stitched":
      return `joins pieces of ${where} with an ellipsis: copy one continuous span`;
    case "not_found":
      return `is not word for word in ${where}: copy the words exactly`;
  }
}
