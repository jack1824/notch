import type { SourceKind, SourcePassage } from "../ai/sources/record";
import type { CraftSource } from "../ai/sources/record";
import { normalizeText } from "../ai/sources/quotes";
import { QUESTION_STOPWORDS, words } from "./aliases";
import { passageProblem } from "./guard";

// Stage 5 of a run (the research judge report §3): the passages the writer may quote. Curated
// craft_sources passages come first (at most 6, already checked by a person), then chunks of 80
// to 150 words from the pages read and the records' own texts (a CC0 museum description, an
// encyclopedia extract, a CC abstract), ranked by BM25 on the question, the must-terms and the
// expansion terms: at most 2 per source and 4 in all. At most 10 passages of 900 characters.
// Deterministic: the same texts and terms always give the same passages. A chunk that reads
// like instructions to an AI is never sent (guard.ts).

export const MAX_SENT_PASSAGES = 10;
export const PASSAGE_CHARS = 900;
const MAX_CURATED_PASSAGES = 6;
const MAX_OTHER_PASSAGES = 4;
const PER_SOURCE = 2;
const CHUNK_MIN_WORDS = 80;
const CHUNK_MAX_WORDS = 150;

export interface PassageCandidate {
  /** The card it belongs to ("vam:O132500"). */
  ref: string;
  title: string;
  url: string;
  publisher: string;
  kind: SourceKind;
  licence: string;
  page: string | null;
  checkedOn: string;
  text: string;
  /** A checked craft_sources passage: sent as it is (clipped), first. */
  curated: boolean;
  /** The curated row's id and craft. */
  craftSourceId?: string;
  craft?: string;
}

/** A passage chosen to send, with the card it came from. */
export type ChosenPassage = (SourcePassage | CraftSource) & { ref: string };

/** Text cut to at most `max` characters at a sentence end (or a word, when one sentence is longer). */
export function clipToSentence(text: string, max = PASSAGE_CHARS): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (end > max / 3) return cut.slice(0, end + 1);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : cut;
}

/** A text in chunks of about 80 to 150 words, at sentence ends. */
export function chunk(text: string): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘(])/);
  const chunks: string[] = [];
  let current: string[] = [];
  let count = 0;
  for (const sentence of sentences) {
    const n = sentence.split(" ").length;
    if (count > 0 && count + n > CHUNK_MAX_WORDS) {
      chunks.push(current.join(" "));
      current = [];
      count = 0;
    }
    current.push(sentence);
    count += n;
    if (count >= CHUNK_MIN_WORDS) {
      chunks.push(current.join(" "));
      current = [];
      count = 0;
    }
  }
  if (current.length > 0) {
    const tail = current.join(" ");
    // A short tail joins the chunk before it when that stays under the cap.
    if (chunks.length > 0 && count < CHUNK_MIN_WORDS / 2 && chunks[chunks.length - 1].split(" ").length + count <= CHUNK_MAX_WORDS) {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${tail}`;
    } else {
      chunks.push(tail);
    }
  }
  return chunks.map((piece) => clipToSentence(piece)).filter((piece) => piece.length >= 40);
}

/** The query's terms for BM25: topic words of the question, the must-terms and the expansions, as words. */
export function queryTerms(question: string, mustTerms: readonly string[], expandTerms: readonly string[]): string[] {
  const all = [question, ...mustTerms, ...expandTerms].flatMap(words).filter((word) => word.length >= 3 && !QUESTION_STOPWORDS.has(word));
  return [...new Set(all)];
}

/** BM25 scores of documents for a query (k1 1.2, b 0.75). */
export function bm25(documents: readonly string[], terms: readonly string[]): number[] {
  const docs = documents.map((doc) => words(doc));
  const avg = docs.reduce((sum, doc) => sum + doc.length, 0) / Math.max(1, docs.length);
  const df = new Map<string, number>();
  for (const term of terms) df.set(term, docs.filter((doc) => doc.includes(term)).length);
  return docs.map((doc) => {
    let score = 0;
    for (const term of terms) {
      const n = df.get(term) ?? 0;
      if (n === 0) continue;
      const tf = doc.filter((word) => word === term).length;
      if (tf === 0) continue;
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * doc.length) / Math.max(1, avg)));
    }
    return Math.round(score * 1e6) / 1e6;
  });
}

/**
 * The passages to send, best first: curated ones first in the order given, then the best
 * chunks of the other texts, each passage at most PASSAGE_CHARS and passing the guard.
 */
export function selectPassages(candidates: readonly PassageCandidate[], terms: readonly string[]): ChosenPassage[] {
  const out: ChosenPassage[] = [];
  const seen = new Set<string>();
  const add = (passage: ChosenPassage) => {
    const key = normalizeText(passage.passage);
    if (seen.has(key) || out.length >= MAX_SENT_PASSAGES) return false;
    seen.add(key);
    out.push(passage);
    return true;
  };
  const base = (candidate: PassageCandidate, text: string) => ({
    ref: candidate.ref,
    title: candidate.title.slice(0, 200),
    url: candidate.url,
    publisher: candidate.publisher.slice(0, 120),
    kind: candidate.kind,
    passage: text,
    page: candidate.page,
    licence: candidate.licence.slice(0, 120) || "Not given",
    checked_on: candidate.checkedOn,
  });

  let curated = 0;
  for (const candidate of candidates) {
    if (!candidate.curated || curated >= MAX_CURATED_PASSAGES) continue;
    const text = clipToSentence(candidate.text);
    if (text.length < 20 || passageProblem(text)) continue;
    const passage = candidate.craftSourceId
      ? { ...base(candidate, text), id: candidate.craftSourceId, craft: candidate.craft ?? candidate.title }
      : base(candidate, text);
    if (add(passage)) curated += 1;
  }

  const pieces = candidates
    .filter((candidate) => !candidate.curated)
    .flatMap((candidate, order) => chunk(candidate.text).map((text) => ({ candidate, text, order })))
    .filter((piece) => passageProblem(piece.text) === null);
  const scores = bm25(
    pieces.map((piece) => piece.text),
    terms,
  );
  const ranked = pieces
    .map((piece, index) => ({ ...piece, score: scores[index], index }))
    .filter((piece) => piece.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const perSource = new Map<string, number>();
  let others = 0;
  for (const piece of ranked) {
    if (others >= MAX_OTHER_PASSAGES) break;
    const used = perSource.get(piece.candidate.ref) ?? 0;
    if (used >= PER_SOURCE) continue;
    if (add(base(piece.candidate, piece.text))) {
      perSource.set(piece.candidate.ref, used + 1);
      others += 1;
    }
  }
  return out;
}
