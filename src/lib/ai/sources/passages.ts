import type { StudentContext } from "../types";
import { checkQuote, containsPhrase, normalizeText, quoteProblem } from "./quotes";
import { SOURCE_KIND_LABELS, SOURCE_KINDS, type CraftSource, type SourceKind, type SourcePassage } from "./record";
import { hasMarkup, looksLikeInstructions, visibleText } from "./visible-text";

// Passage ids and the "No reliable source found" rule (docs/BRANCH_AI_PLAN.md §7.2).
//
// The route retrieves up to MAX_PASSAGES passages for a question and puts them in
// StudentContext.passages with ids S1..Sn, in the order they are sent (toContextPassages).
// The model cites a passage only by that id and must copy a quote from it; it never sees or
// writes a URL. Code then keeps a claim only when its id was sent, its quote of at least
// CLAIM_QUOTE_MIN_WORDS words is in that passage, and every number and name in the claim's
// sentence is in that passage too (claimProblem), attaches the source's title, link and
// licence (citedSources), and turns every claim that fails into a "No reliable source found"
// line (applyNotFoundRule). A real quote can still be attached to a claim it does not support
// ("it is applied" under an invented inventor and year): the length rule and the
// number-and-name rule catch the cheap cases, and the card always shows the quote.

export const MAX_PASSAGES = 12;

/** Every id a passage can have, so output schemas can list them as an enum. */
export const PASSAGE_IDS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10", "S11", "S12"] as const;

export type PassageId = (typeof PASSAGE_IDS)[number];

/** The id of the passage sent at `index` (0-based): 0 → "S1". */
export function passageId(index: number): PassageId {
  const id = PASSAGE_IDS[index];
  if (id === undefined) throw new RangeError(`At most ${MAX_PASSAGES} passages can be sent`);
  return id;
}

export function isPassageId(value: unknown): value is PassageId {
  return typeof value === "string" && (PASSAGE_IDS as readonly string[]).includes(value);
}

/** A passage as StudentContext carries it. */
export type ContextPassage = StudentContext["passages"][number];

/** What the source chip shows beyond the context's fields. */
export interface PassageMeta {
  kind: SourceKind;
  licence: string;
  page: string | null;
  checkedOn: string;
  /** The reading list's craft, for curated rows; null for open sources. */
  craft: string | null;
}

/** A context passage that also carries its chip details (what toContextPassages makes). */
export type SourcedPassage = ContextPassage & PassageMeta;

/**
 * Passages as StudentContext.passages, with ids S1..Sn in the order given. Text with markup
 * is cut down to what a reader sees (no comments, hidden elements or tags), so nothing hidden
 * in a fetched page is sent or can pass a quote check. A passage that still reads like
 * instructions to an AI after that is not a source and is left out (looksLikeInstructions).
 * Repeats (same link and same words) are sent once, empty passages not at all, and only the
 * first MAX_PASSAGES are kept. Each passage also carries its kind, licence, page and checked
 * date, which citedSources puts on the chip.
 */
export function toContextPassages(passages: readonly (SourcePassage | CraftSource)[]): SourcedPassage[] {
  const seen = new Set<string>();
  const out: SourcedPassage[] = [];
  for (const passage of passages) {
    const text = hasMarkup(passage.passage) ? visibleText(passage.passage) : passage.passage.trim();
    const key = `${passage.url}\n${normalizeText(text)}`;
    if (normalizeText(text) === "" || seen.has(key) || looksLikeInstructions(text)) continue;
    seen.add(key);
    if (out.length === MAX_PASSAGES) break;
    out.push({
      id: passageId(out.length),
      title: passage.title,
      url: passage.url,
      publisher: passage.publisher,
      text,
      kind: passage.kind,
      licence: passage.licence,
      page: passage.page,
      checkedOn: passage.checked_on,
      craft: "craft" in passage ? passage.craft : null,
    });
  }
  return out;
}

/** The chip details of a context passage, when the route sent them (toContextPassages does). */
export function passageMetaOf(passage: ContextPassage): PassageMeta | null {
  const extra = passage as ContextPassage & Partial<Record<keyof PassageMeta, unknown>>;
  if (!(SOURCE_KINDS as readonly unknown[]).includes(extra.kind) || typeof extra.licence !== "string") return null;
  return {
    kind: extra.kind as SourceKind,
    licence: extra.licence,
    page: typeof extra.page === "string" ? extra.page : null,
    checkedOn: typeof extra.checkedOn === "string" ? extra.checkedOn : "",
    craft: typeof extra.craft === "string" ? extra.craft : null,
  };
}

/** What the model is shown of each passage: no URL, so it cannot write one. */
export function passagesForPrompt(passages: readonly ContextPassage[]) {
  return passages.map((passage) => {
    const meta = passageMetaOf(passage);
    return {
      id: passage.id,
      title: passage.title,
      publisher: passage.publisher,
      kind: meta ? SOURCE_KIND_LABELS[meta.kind] : null,
      page: meta?.page ?? null,
      text: passage.text,
    };
  });
}

/** What a cited claim needs for the checks: the passage id, the words copied from it and, when there is one, the claim's sentence. */
export interface CitingClaim {
  source_id: string;
  quote: string;
  /** The claim's own sentence: its numbers and names must be in the passage. */
  text?: string;
}

/** A quote shorter than this cannot show where a claim came from ("it is applied"). The prompt asks for 5 to 30. */
export const CLAIM_QUOTE_MIN_WORDS = 5;

/** Spelled-out numbers a passage may use for a number a claim writes in digits. */
const NUMBER_WORDS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18",
  nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90",
  hundred: "100", thousand: "1000", dozen: "12", twice: "2", first: "1", second: "2", third: "3", fourth: "4", fifth: "5",
  sixth: "6", seventh: "7", eighth: "8", ninth: "9", tenth: "10", eleventh: "11", twelfth: "12",
};

/** The numbers a text writes in digits: "9th" gives 9, "1,500" gives 1 and 500. */
function digitsIn(text: string): Set<string> {
  const found = new Set<string>();
  for (const digits of normalizeText(text).match(/\p{Nd}+/gu) ?? []) {
    // Leading zeros do not count ("07" is 7); digits of other scripts are compared as written.
    found.add(/^[0-9]+$/.test(digits) ? String(Number(digits)) : digits);
  }
  return found;
}

/** The numbers a text states, in digits or spelled out ("two", "ninth"). */
function numbersIn(text: string): Set<string> {
  const found = digitsIn(text);
  for (const word of normalizeText(text).split(" ")) {
    const spelled = NUMBER_WORDS[word];
    if (spelled) found.add(spelled);
  }
  return found;
}

/**
 * Names in a sentence: capitalised words that do not start a sentence ("Bagru", "Chhipa",
 * "GI"), without a possessive. A name at the very start of a sentence is not told from an
 * ordinary capitalised word, so it is not checked; numbers are.
 */
function namesIn(text: string): string[] {
  const names: string[] = [];
  for (const sentence of text.split(/(?<=[.!?:;])\s+|\n+/)) {
    const words = sentence.trim().split(/\s+/);
    words.slice(1).forEach((raw) => {
      const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/u, "");
      if (word.length >= 2 && /^\p{Lu}/u.test(word)) names.push(word);
    });
  }
  return [...new Set(names)];
}

/**
 * What a claim's sentence states that its passage does not: each number it writes in digits
 * that the passage does not state (in digits or spelled out), and each name (a capitalised
 * word inside a sentence) that the passage does not have. An invented year, count, place or
 * person attached to a real quote shows up here.
 */
export function unsupportedSpecifics(claimText: string, passageText: string): string[] {
  const passageNumbers = numbersIn(passageText);
  const missing = [...digitsIn(claimText)].filter((number) => !passageNumbers.has(number));
  for (const name of namesIn(claimText)) if (!containsPhrase(passageText, name)) missing.push(name);
  return missing;
}

/**
 * Why a claim cannot be shown with its source, as one repair issue ("cites S7, which was not
 * sent"), or null when its id was sent, its quote is in that passage, and its sentence states
 * no number or name the passage (its title or its text) does not.
 */
export function claimProblem(claim: CitingClaim, passages: readonly ContextPassage[]): string | null {
  const passage = passages.find((candidate) => candidate.id === claim.source_id);
  if (!passage) {
    const sent = passages.map((candidate) => candidate.id);
    return sent.length === 0
      ? `cites ${claim.source_id}, but no passages were sent: move the point to not_found`
      : `cites ${claim.source_id}, which was not sent (only ${sent.join(", ")} were)`;
  }
  const options = { minWords: CLAIM_QUOTE_MIN_WORDS };
  const result = checkQuote(claim.quote, passage.text, options);
  if (!result.ok) return `has a quote that ${quoteProblem(result, passage.id, options)}`;
  // The record's own title is part of what the source says ("Ajrakh process samples by Ismail
  // Mohammad Khatri, 2006"): a maker or date named there may be said; the quote stays the text's.
  const missing = claim.text ? unsupportedSpecifics(claim.text, `${passage.title}\n${passage.text}`) : [];
  if (missing.length > 0) {
    return `says ${missing.map((entry) => `"${entry}"`).join(", ")}, which ${passage.id} does not: say only what the passage says`;
  }
  return null;
}

/** A source as the answer card and ai_actions.output keep it. */
export interface CitedSource {
  id: string;
  title: string;
  url: string;
  publisher: string;
  kind: SourceKind | null;
  /** "Encyclopedia", "GI registry". */
  kind_label: string | null;
  licence: string | null;
  page: string | null;
  checked_on: string | null;
  /** The quotes the answer took from it, as the model copied them. */
  quotes: string[];
}

/**
 * The sources behind the claims that check out, in order of first citation, each with the
 * quotes taken from it. Title, link, publisher and licence come from the passages, never
 * from the model.
 */
export function citedSources(claims: readonly CitingClaim[], passages: readonly ContextPassage[]): CitedSource[] {
  const byId = new Map<string, CitedSource>();
  for (const claim of claims) {
    if (claimProblem(claim, passages) !== null) continue;
    const passage = passages.find((candidate) => candidate.id === claim.source_id)!;
    let source = byId.get(passage.id);
    if (!source) {
      const meta = passageMetaOf(passage);
      source = {
        id: passage.id,
        title: passage.title,
        url: passage.url,
        publisher: passage.publisher,
        kind: meta?.kind ?? null,
        kind_label: meta ? SOURCE_KIND_LABELS[meta.kind] : null,
        licence: meta?.licence ?? null,
        page: meta?.page ?? null,
        checked_on: meta?.checkedOn || null,
        quotes: [],
      };
      byId.set(passage.id, source);
    }
    const quote = claim.quote.trim();
    if (!source.quotes.some((known) => normalizeText(known) === normalizeText(quote))) source.quotes.push(quote);
  }
  return [...byId.values()];
}

/** The card's words for a question no passage answers (docs/SCREENS.md §13). */
export const NO_SOURCE = "No reliable source found";

/** "No reliable source found for: how long the mud dries" */
export function noSourceLine(question: string): string {
  return `${NO_SOURCE} for: ${question.trim().replace(/[.?!]+$/, "")}`;
}

export interface NotFoundEntry {
  question: string;
}

/**
 * The "No reliable source found" rule: a claim is shown only with a passage that was sent
 * and a quote that is in it. Every other claim is taken out, and what it was about goes to
 * not_found instead, so an unsourced sentence never reaches the student, not even greyed out.
 * When nothing is left at all, the student's question itself goes to not_found.
 */
export function applyNotFoundRule<C extends CitingClaim & { about: string }>(
  answer: { claims: readonly C[]; not_found: readonly NotFoundEntry[] },
  passages: readonly ContextPassage[],
  question: string | null,
): { claims: C[]; not_found: NotFoundEntry[] } {
  const claims = answer.claims.filter((claim) => claimProblem(claim, passages) === null);
  const topics = [
    ...answer.not_found.map((entry) => entry.question),
    ...answer.claims.filter((claim) => !claims.includes(claim)).map((claim) => claim.about),
  ];
  if (claims.length === 0 && topics.length === 0 && question) topics.push(question);
  const seen = new Set<string>();
  const not_found: NotFoundEntry[] = [];
  for (const topic of topics) {
    const key = normalizeText(topic);
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    not_found.push({ question: topic.trim() });
  }
  return { claims, not_found };
}
