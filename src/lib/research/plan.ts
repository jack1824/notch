import * as z from "zod";
import { normalizeText } from "../ai/sources/quotes";
import { blocks, instructionsFor, line } from "../ai/capabilities/shared";
import type { CapabilityDef } from "../ai/types";
import {
  ambiguityIn,
  craftSpellingsIn,
  expansionsFor,
  hasPhrase,
  isKnownSpelling,
  periodIn,
  phrasesIn,
  placeIn,
  spellingsIn,
  topicWordsOf,
} from "./aliases";
import { INTENTS, SCOPES, type Intent, type PlanQueries, type ResearchPlan, type Scope } from "./types";

// Stage 1 of a research run (the research judge report §3): the question, the discipline, the
// stage, the project's title and its references' tags become a search plan. The fast model
// writes it in strict JSON (run through runCapability on AI_MODEL_FAST, never counted, never
// logged); when it is off, busy, slow or wrong, codePlan builds one from the alias table.
// Either way sanitizePlan decides what leaves Notch: no addresses, emails, handles or long
// numbers, at most 8 words a query, and a must-term only when the question or the alias table
// has it. The planner never sees the student's notes or anything fetched.

export const MAX_QUERY_WORDS = 8;

const term = z.string().trim().min(1).max(40);
const searchWords = z.string().trim().max(80).nullable();

export const planInput = z.object({
  question: z.string().trim().min(3, "Ask a question first.").max(500),
  scope: z.enum(SCOPES),
  discipline: z.string().trim().max(40),
  stage: z.string().trim().max(80).nullable(),
  project_title: z.string().trim().max(200).nullable(),
  /** Tags of the references linked to the project (never notes). */
  tags: z.array(z.string().trim().min(1).max(40)).max(12),
});

export type PlanInput = z.infer<typeof planInput>;

/** What the fast model writes: every field required, as Groq's strict mode needs. */
export const planOutput = z.object({
  topic: line(60).describe('A short name for the topic: "ajrakh", "1970s workwear".'),
  restated: line(200).describe("The question in one plain line, as the student would agree with."),
  intent: z.array(z.enum(INTENTS)).min(1).max(3),
  must_terms: z
    .array(term)
    .min(1)
    .max(4)
    .describe("Words a relevant result must contain (any one), with spellings: ajrakh, ajrak. Only words in the question or known spellings of them."),
  expand_terms: z.array(term).max(8).describe("Related search words: techniques, objects, places, other spellings. Never names of people."),
  place: z.string().trim().max(60).nullable(),
  date_from: z.number().int().min(-3000).max(2100).nullable(),
  date_to: z.number().int().min(-3000).max(2100).nullable(),
  queries: z.object({
    museums: searchWords.describe("Object words for museum collections, at most 8 words"),
    images: searchWords.describe("Words for licensed photographs of places and processes, at most 8 words"),
    scholarly: searchWords.describe("Words for papers, at most 8 words"),
    books: searchWords.describe("Words for books, at most 8 words"),
    encyclopedia: searchWords.describe("The encyclopedia article's likely title, at most 5 words"),
    video: searchWords.describe("Words for process videos, or null"),
    web: searchWords.describe("Words describing the ideal web page (a craft documentation page, a museum essay), at most 8 words, or null"),
  }),
  clarify: z.object({ question: line(120), options: z.array(line(60)).min(2).max(4) }).nullable(),
  covers: z.array(line(140)).min(1).max(4).describe("The parts of the question the answer must cover, as short phrases."),
});

export type PlanOutput = z.infer<typeof planOutput>;

const RULES = `
Plan a search for the student's research question in request.question. You do not answer it: Notch's code searches museum collections, image archives, papers, books, an encyclopedia, a curated craft list and the web with the words you choose, then another step writes the answer from what is found.

- topic: a short name for what is asked about.
- restated: the question in one plain line.
- intent: what kind of question it is (craft, technique, history, designer, visual, material, paper, place), 1 to 3.
- must_terms: 1 to 4 words a relevant result must contain (any one of them). Use the craft, technique or object the question names, with its other spellings from request.known_spellings. Never a word that is not in the question or in known_spellings.
- expand_terms: up to 8 related search words: techniques, materials, object types, regions, other spellings. Never the names of people, workshops or businesses.
- place, date_from, date_to: only when the question gives them ("1970s" is 1970 to 1979).
- queries: words for each kind of source, at most 8 words each. Museum queries use object words ("jumpsuit", "boiler suit") rather than the question's phrasing. web describes the ideal page, never a shop. Use null for a kind of source that cannot help.
- clarify: only when request.ambiguous names a term that could mean different things; then a short question and 2 to 4 options. Otherwise null.
- covers: 1 to 4 short phrases, the parts of the question the answer must cover.
- Never include addresses, email addresses, handles or the student's personal details in any field.
`;

export const researchPlanner: CapabilityDef<PlanInput, PlanOutput> = {
  // Routed as research_partner on the fast slot (AI_MODEL_FAST); never logged, never counted.
  id: "research_partner",
  promptVersion: 1,
  input: planInput,
  output: planOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 900,
  temperature: 0.1,
  build(input) {
    const ambiguous = ambiguityIn(input.question);
    return {
      instructions: instructionsFor(RULES),
      parts: blocks(
        { discipline: input.discipline.replace(/_/g, " "), stage: input.stage, project_title: input.project_title, reference_tags: input.tags },
        {
          question: input.question,
          scope: input.scope,
          known_spellings: spellingsIn(input.question),
          ambiguous: ambiguous ? { term: ambiguous.term, options: ambiguous.options } : null,
        },
      ),
    };
  },
  check() {
    // Everything that matters is enforced by sanitizePlan in code; a repair call would cost more than it saves.
    return [];
  },
  finish: (output) => output,
  summary: () => "Planned a search",
};

// ---------------------------------------------------------------------------------------
// The code planner
// ---------------------------------------------------------------------------------------

function capWords(text: string, max = MAX_QUERY_WORDS): string {
  return text.trim().split(/\s+/).slice(0, max).join(" ");
}

function intentsFor(question: string, hasCraft: boolean, period: boolean): Intent[] {
  const q = question.toLowerCase();
  const out: Intent[] = [];
  if (hasCraft) out.push("craft");
  if (/\b(how|process|technique|method|steps|made|make|cutting|dye|dyeing|weave|weaving|print(ing)?|construction|pattern)\b/.test(q)) out.push("technique");
  if (period || /\b(history|origin|when|period|century|decade|era|vintage)\b/.test(q)) out.push("history");
  if (/\b(designer|collection|runway|brand|house)\b/.test(q)) out.push("designer");
  if (/\b(paper|papers|journal|thesis|study|studies|academic)\b/.test(q)) out.push("paper");
  if (/\b(visit|museum|where to see|places?)\b/.test(q)) out.push("place");
  if (out.length === 0) out.push("visual");
  return [...new Set(out)].slice(0, 3);
}

/**
 * A plan built by code from the question and the alias table, for when the fast model is off,
 * busy, slow or wrong: the craft's spellings or the question's own topic words as must-terms,
 * the table's expansions, a decade or century, a known place, the ambiguous term's options.
 */
export function codePlan(question: string, scope: Scope): ResearchPlan {
  const spellings = spellingsIn(question);
  const crafts = craftSpellingsIn(question);
  const phrases = phrasesIn(question);
  const topicWords = topicWordsOf(question).filter((word) => !phrases.some((phrase) => hasPhrase(phrase, word)));
  const must: string[] = [];
  // A named craft is distinctive on its own ("silk" beside "Kanchipuram" would let any silk in).
  for (const group of crafts) must.push(...group.slice(0, 2));
  if (crafts.length === 0) {
    for (const group of spellings) must.push(group[0]);
    for (const phrase of phrases) if (must.length < 3 && !must.some((known) => hasPhrase(known, phrase))) must.push(phrase);
    for (const word of topicWords) {
      if (must.length >= 2) break;
      if (!must.some((known) => hasPhrase(known, word) || hasPhrase(word, known))) must.push(word);
    }
  }
  const mustTerms = [...new Map(must.slice(0, 4).map((value) => [normalizeText(value), value])).values()];
  if (mustTerms.length === 0) mustTerms.push(capWords(question, 3));
  const period = periodIn(question);
  const place = placeIn(question);
  const ambiguous = ambiguityIn(question);
  const main = crafts[0]?.[0] || spellings[0]?.[0] || phrases[0] || topicWords.slice(0, 2).join(" ") || mustTerms[0];
  const core = capWords([main, ...topicWords.filter((word) => !hasPhrase(main, word))].join(" "), 4);
  const expandTerms = expansionsFor(question).slice(0, 8);
  const intent = intentsFor(question, crafts.length > 0, period !== null);
  const queries: PlanQueries = {
    // Museum and book searches match every word: the craft or topic alone finds the most.
    museums: main,
    images: core,
    scholarly: capWords(question.replace(/[?!.]/g, ""), MAX_QUERY_WORDS),
    books: main,
    encyclopedia: capWords(core, 2),
    video: intent.includes("technique") || scope === "watch" ? capWords(`${core} process`, MAX_QUERY_WORDS) : null,
    web: capWords(`${core} ${intent.includes("craft") ? "craft documentation" : intent.includes("history") ? "history" : "techniques"}`, MAX_QUERY_WORDS),
  };
  return sanitizePlan(
    {
      topic: capWords(main, 6),
      restated: question.trim().replace(/\s+/g, " ").slice(0, 200),
      intent,
      mustTerms,
      expandTerms,
      place: place?.name ?? null,
      dateFrom: period?.from ?? null,
      dateTo: period?.to ?? null,
      queries,
      clarify: ambiguous ? { question: ambiguous.question, options: [...ambiguous.options] } : null,
      covers: [question.trim().replace(/\s+/g, " ").slice(0, 140)],
      by: "code",
    },
    question,
  );
}

// ---------------------------------------------------------------------------------------
// What may leave Notch
// ---------------------------------------------------------------------------------------

const URLISH = /\b(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.(?:com|org|net|in|io|co|edu|gov|ai)(?:\/\S*)?\b/gi;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
const HANDLE = /(^|\s)@[\w.]+/g;
const LONG_NUMBER = /\b\d{5,}\b/g;

/** Text with addresses, emails, handles and long numbers taken out, spaces tidied. */
export function scrub(text: string): string {
  return text.replace(EMAIL, " ").replace(URLISH, " ").replace(HANDLE, " ").replace(LONG_NUMBER, " ").replace(/[<>{}[\]|\\^`]/g, " ").replace(/\s+/g, " ").trim();
}

function cleanQuery(value: string | null | undefined, max = MAX_QUERY_WORDS): string | null {
  if (!value) return null;
  const text = capWords(scrub(value), max);
  return text.length >= 2 ? text.slice(0, 80) : null;
}

function cleanList(values: readonly string[], max: number, length = 40): string[] {
  const out = new Map<string, string>();
  for (const value of values) {
    const text = scrub(value).slice(0, length).trim();
    if (text.length < 2) continue;
    out.set(normalizeText(text), text);
    if (out.size >= max) break;
  }
  return [...out.values()];
}

/**
 * The plan as it may be used: queries scrubbed and capped at 8 words, must-terms kept only when
 * the question (or the alias table, for a spelling of something the question names) has them,
 * dates in order, at most 4 must-terms, 8 expansions and 4 covers. When no must-term survives,
 * the code planner's take their place.
 */
export function sanitizePlan(plan: ResearchPlan, question: string): ResearchPlan {
  let mustTerms = cleanList(plan.mustTerms, 4).filter((value) => hasPhrase(question, value) || isKnownSpelling(value, question));
  // The craft the question names is always a must-term, even when the model left it out
  // ("Kanchipuram silk korvai" came back as korvai alone).
  const named = craftSpellingsIn(question)
    .map((group) => group.find((spelling) => hasPhrase(question, spelling)) ?? group[0])
    .filter((spelling) => !mustTerms.some((term) => normalizeText(term) === normalizeText(spelling)));
  mustTerms = [...named, ...mustTerms].slice(0, 4);
  if (mustTerms.length === 0 && plan.by === "model") mustTerms = codePlan(question, "all").mustTerms;
  if (mustTerms.length === 0) mustTerms = cleanList([capWords(question, 2)], 1);
  const intents = [...new Set(plan.intent.filter((intent) => (INTENTS as readonly string[]).includes(intent)))].slice(0, 3);
  let dateFrom = plan.dateFrom;
  let dateTo = plan.dateTo;
  if (dateFrom !== null && dateTo !== null && dateFrom > dateTo) [dateFrom, dateTo] = [dateTo, dateFrom];
  const clarify =
    plan.clarify && plan.clarify.options.length >= 2
      ? { question: scrub(plan.clarify.question).slice(0, 120) || "Did you mean", options: cleanList(plan.clarify.options, 4, 60) }
      : null;
  return {
    topic: scrub(plan.topic).slice(0, 60) || mustTerms[0],
    restated: scrub(plan.restated).slice(0, 200) || question.slice(0, 200),
    intent: intents.length > 0 ? intents : ["visual"],
    // Other spellings of each must-term count too: the relevance filter looks them up (spellingsOf).
    mustTerms,
    expandTerms: cleanList(plan.expandTerms, 8),
    place: plan.place ? scrub(plan.place).slice(0, 60) || null : null,
    dateFrom,
    dateTo,
    queries: {
      museums: cleanQuery(plan.queries.museums),
      images: cleanQuery(plan.queries.images),
      scholarly: cleanQuery(plan.queries.scholarly),
      books: cleanQuery(plan.queries.books),
      encyclopedia: cleanQuery(plan.queries.encyclopedia, 5),
      video: cleanQuery(plan.queries.video),
      web: cleanQuery(plan.queries.web),
    },
    clarify: clarify && clarify.options.length >= 2 ? clarify : null,
    covers: cleanList(plan.covers, 4, 140).length > 0 ? cleanList(plan.covers, 4, 140) : [question.slice(0, 140)],
    by: plan.by,
  };
}

/** The model's plan in the pipeline's shape (then sanitized). */
export function fromModel(output: PlanOutput, question: string): ResearchPlan {
  return sanitizePlan(
    {
      topic: output.topic,
      restated: output.restated,
      intent: output.intent,
      mustTerms: output.must_terms,
      expandTerms: output.expand_terms,
      place: output.place,
      dateFrom: output.date_from,
      dateTo: output.date_to,
      queries: output.queries,
      clarify: output.clarify,
      covers: output.covers,
      by: "model",
    },
    question,
  );
}
