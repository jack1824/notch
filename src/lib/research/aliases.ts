import { normalizeText } from "../ai/sources/quotes";

// Spellings, transliterations and related search words for the crafts and topics students ask
// about most (the research judge report §3, aliases.ts; needs report §3 R2; archives report §1),
// and the terms that need a "Did you mean" chip (boro, Chettinad, khadi). Used by the code
// planner (when the fast model is not available), by sanitizePlan (a must-term the model wrote
// is kept only when the question or this table has it), by the relevance filter and to match
// curated craft_sources rows. Plain data and pure helpers; no fetching.

/** Each group is one thing written several ways. The first spelling is the one searched for first. */
export const SPELLING_GROUPS: readonly (readonly string[])[] = [
  ["ajrakh", "ajrak", "ajarakh"],
  ["kanchipuram", "kancheepuram", "kanjivaram", "kanjeevaram", "conjeeveram"],
  ["kalamkari", "qalamkari"],
  ["chintz", "sits", "palampore", "pintado"],
  ["sungudi", "sungadi", "chungidi", "chungadi"],
  ["kandangi", "kandanghi"],
  ["toda", "pukhoor", "pugur", "puthkuli", "putkuli"],
  ["jamakkalam", "jamukkalam"],
  ["patola", "patolu"],
  ["bandhani", "bandhej"],
  ["chikankari", "chikan"],
  ["khadi", "khaddar"],
  ["zari", "jari"],
  ["korvai"],
  ["dabu", "daboo"],
  ["phulkari", "bagh"],
  ["kantha", "nakshi kantha"],
  ["banarasi", "benarasi", "banaras brocade"],
  ["pochampally", "pochampalli"],
  ["zero waste", "zero-waste"],
  ["workwear", "work wear"],
  ["boiler suit", "boilersuit"],
];

/** Spelling groups that name a design topic rather than a craft: a result needs more context than the word alone. */
const TOPIC_GROUPS = new Set(["zero waste", "workwear", "boiler suit"]);

/** The craft spelling groups a text mentions (not the topic ones). */
export function craftSpellingsIn(text: string): string[][] {
  return spellingsIn(text).filter((group) => !TOPIC_GROUPS.has(group[0]));
}

/** Whether a term is a craft's name or spelling (distinctive on its own), not a general topic. */
export function isCraftTerm(term: string): boolean {
  return craftSpellingsIn(term).length > 0;
}

/** Words that mark a picture or page as being about textiles or clothing. */
export const TEXTILE_WORDS: readonly string[] = [
  "textile", "textiles", "fabric", "fabrics", "cloth", "garment", "garments", "dress", "clothing", "fashion", "pattern",
  "patterns", "sewing", "weaving", "woven", "loom", "embroidery", "embroidered", "print", "printed", "printing", "dye",
  "dyed", "dyeing", "sari", "saree", "shawl", "vest", "jacket", "coat", "trousers", "overalls", "jumpsuit", "denim",
  "yarn", "thread", "craft", "artisan", "tailor", "tailoring", "uniform", "apparel",
];

/**
 * Words that widen a search on a topic (techniques, objects, places), used for ranking and
 * passages and in the code planner's queries. Never names of people.
 */
export const TOPIC_EXPANSIONS: Readonly<Record<string, readonly string[]>> = {
  ajrakh: ["resist printing", "block printing", "Kutch", "Sindh", "indigo", "madder"],
  kanchipuram: ["korvai", "zari", "silk sari", "Tamil Nadu", "temple border"],
  korvai: ["Kanchipuram", "silk sari", "border", "interlocking weft"],
  kalamkari: ["chintz", "Srikalahasti", "Machilipatnam", "mordant painting", "natural dyes"],
  chintz: ["kalamkari", "Coromandel", "painted cotton", "mordant dyeing"],
  toda: ["Nilgiris", "embroidery", "shawl", "cloak", "red and black"],
  sungudi: ["Madurai", "tie-dye", "cotton sari"],
  kandangi: ["Chettinad", "cotton sari", "Karaikudi"],
  "zero waste": ["pattern cutting", "pattern making", "fabric waste", "garment design"],
  workwear: ["boiler suit", "overalls", "jumpsuit", "chore coat", "work jacket", "denim", "dungarees"],
  pleats: ["pleating", "heat-set", "plissé"],
  indigo: ["natural dye", "vat dyeing", "resist dyeing"],
  ikat: ["resist dyeing", "tie-dyed yarn", "double ikat"],
  bandhani: ["tie-dye", "Kutch", "Rajasthan"],
  khadi: ["handspun", "handwoven", "cotton"],
};

/** Multi-word ideas kept together as one term ("zero waste", not "zero" and "waste"). */
export const KNOWN_PHRASES: readonly string[] = [
  "zero waste",
  "pattern cutting",
  "pattern making",
  "block print",
  "block printing",
  "resist printing",
  "resist dyeing",
  "natural dye",
  "natural dyes",
  "boiler suit",
  "chore coat",
  "silk sari",
  "silk saree",
  "double ikat",
  "temple border",
  "tie dye",
  "tie-dye",
  "hand block",
  "hand painted",
  "mordant painting",
];

/** A term that means different things to different searches, with what to ask instead. */
export interface AmbiguousTerm {
  term: string;
  /** Words that, when present, settle which one the student means (no chips then). */
  settledBy: readonly string[];
  question: string;
  options: readonly string[];
}

/** The judge report's ambiguous terms (needs report: "Chettinad" brings chicken curry, "boro" rice, "khadi" a drink). */
export const AMBIGUOUS_TERMS: readonly AmbiguousTerm[] = [
  {
    term: "chettinad",
    settledBy: ["sari", "saree", "saris", "sarees", "kandangi", "cotton", "tile", "tiles", "athangudi", "architecture", "house", "houses", "mansion", "mansions", "palace"],
    question: "Did you mean",
    options: ["Kandangi cotton saris", "Athangudi tiles", "Chettinad architecture"],
  },
  {
    term: "boro",
    settledBy: ["japan", "japanese", "mending", "patchwork", "sashiko", "indigo", "bodo", "assam"],
    question: "Did you mean",
    options: ["Japanese boro mending", "Bodo weaving of Assam"],
  },
  {
    term: "khadi",
    settledBy: ["handspun", "handwoven", "spinning", "charkha", "cloth", "fabric", "cotton", "ponduru", "gandhi", "freedom", "swadeshi"],
    question: "Did you mean",
    options: ["Khadi cloth, handspun and handwoven", "Khadi and the freedom movement"],
  },
];

/** Place names a question may carry, with the region they sit in. */
export const KNOWN_PLACES: readonly { name: string; region: string | null; india: boolean }[] = [
  { name: "Tamil Nadu", region: "Tamil Nadu", india: true },
  { name: "Chennai", region: "Tamil Nadu", india: true },
  { name: "Madras", region: "Tamil Nadu", india: true },
  { name: "Madurai", region: "Tamil Nadu", india: true },
  { name: "Kanchipuram", region: "Tamil Nadu", india: true },
  { name: "Nilgiris", region: "Tamil Nadu", india: true },
  { name: "Chettinad", region: "Tamil Nadu", india: true },
  { name: "Kutch", region: "Gujarat", india: true },
  { name: "Gujarat", region: "Gujarat", india: true },
  { name: "Rajasthan", region: "Rajasthan", india: true },
  { name: "Bagru", region: "Rajasthan", india: true },
  { name: "Andhra Pradesh", region: "Andhra Pradesh", india: true },
  { name: "Telangana", region: "Telangana", india: true },
  { name: "Bengal", region: "West Bengal", india: true },
  { name: "Kerala", region: "Kerala", india: true },
  { name: "India", region: null, india: true },
  { name: "Japan", region: null, india: false },
  { name: "Sindh", region: null, india: false },
];

/** Words that say nothing about the topic of a research question. */
export const QUESTION_STOPWORDS = new Set(
  (
    "a an and are as at be been being but by can could did do does doing for from had has have how i if in into is it its " +
    "me my of on or our please should so tell than that the their them then there these they this those to was we were " +
    "what when where which who whom why will with would you your about any some find show give explain examples example " +
    "ideas idea references reference research researching look looks looking like use used using made make making get " +
    "need want know more most much many also just only very really best good great new old story stories inspiration " +
    "inspired project brief collection collections designs design textile textiles fabric fabrics print prints printing " +
    "picture pictures image images photo photos thing things way ways kind kinds type types work works history"
  ).split(" "),
);

/** Words too generic to identify a curated craft on their own. */
const GENERIC_CRAFT_WORDS = new Set(
  "silk cotton sari saree saris sarees weaving woven weave printing printed print block embroidery painting paintings handloom handlooms overview natural dyes and the of craft crafts manuscripts indian india".split(
    " ",
  ),
);

/** Lowercase words in order, as the quote checks compare them. */
export function words(text: string): string[] {
  const normalized = normalizeText(text);
  return normalized ? normalized.split(" ") : [];
}

/** Whether `phrase` appears whole in `text` (case, spacing and punctuation ignored). */
export function hasPhrase(text: string, phrase: string): boolean {
  const needle = normalizeText(phrase);
  return needle !== "" && ` ${normalizeText(text)} `.includes(` ${needle} `);
}

/** The spelling groups a text mentions, each in its table order. */
export function spellingsIn(text: string): string[][] {
  return SPELLING_GROUPS.filter((group) => group.some((spelling) => hasPhrase(text, spelling))).map((group) => [...group]);
}

/** Every spelling of a term (itself first), from the table; the term alone when the table has none. */
export function spellingsOf(term: string): string[] {
  const key = normalizeText(term);
  const group = SPELLING_GROUPS.find((candidate) => candidate.some((spelling) => normalizeText(spelling) === key));
  return group ? [term, ...group.filter((spelling) => normalizeText(spelling) !== key)] : [term];
}

/** Whether the table knows `term` as a spelling of something the question mentions. */
export function isKnownSpelling(term: string, question: string): boolean {
  const key = normalizeText(term);
  return spellingsIn(question).some((group) => group.some((spelling) => normalizeText(spelling) === key));
}

/** The expansion words for every topic a text mentions (any spelling), each once. */
export function expansionsFor(text: string): string[] {
  const out: string[] = [];
  for (const [topic, more] of Object.entries(TOPIC_EXPANSIONS)) {
    if (spellingsOf(topic).some((spelling) => hasPhrase(text, spelling))) out.push(...more);
  }
  return [...new Map(out.map((term) => [normalizeText(term), term])).values()];
}

/** The ambiguous term a question uses without the words that settle it, or null. */
export function ambiguityIn(question: string): AmbiguousTerm | null {
  const asked = new Set(words(question));
  for (const term of AMBIGUOUS_TERMS) {
    if (!asked.has(term.term)) continue;
    if (term.settledBy.some((word) => asked.has(word))) continue;
    return term;
  }
  return null;
}

/** The first known place a text names. */
export function placeIn(text: string): (typeof KNOWN_PLACES)[number] | null {
  return KNOWN_PLACES.find((place) => hasPhrase(text, place.name)) ?? null;
}

/** A period the text names: "1970s", "70s", "19th century", "1940 to 1960". */
export function periodIn(text: string): { from: number; to: number } | null {
  const lower = text.toLowerCase();
  const range = /\b(1[0-9]{3}|20[0-9]{2})\s*(?:-|–|to|until)\s*(1[0-9]{3}|20[0-9]{2})\b/.exec(lower);
  if (range) {
    const from = Number(range[1]);
    const to = Number(range[2]);
    return from <= to ? { from, to } : { from: to, to: from };
  }
  const decade = /\b(1[0-9]{2}|20[0-9])0s\b/.exec(lower);
  if (decade) {
    const from = Number(decade[1]) * 10;
    return { from, to: from + 9 };
  }
  const short = /\b'?([2-9]0)s\b/.exec(lower);
  if (short) {
    const from = 1900 + Number(short[1]);
    return { from, to: from + 9 };
  }
  const century = /\b(1[0-9]|20|[1-9])(?:st|nd|rd|th)[\s-]century\b/.exec(lower);
  if (century) {
    const n = Number(century[1]);
    return { from: (n - 1) * 100, to: n * 100 - 1 };
  }
  return null;
}

/** The known multi-word phrases a text uses, longest first. */
export function phrasesIn(text: string): string[] {
  return KNOWN_PHRASES.filter((phrase) => hasPhrase(text, phrase)).sort((a, b) => b.length - a.length);
}

/** The words of a question that carry its topic, in order, each once. */
export function topicWordsOf(question: string): string[] {
  return [...new Set(words(question).filter((word) => word.length >= 3 && !QUESTION_STOPWORDS.has(word) && !/^\d+s?$/.test(word)))];
}

/**
 * The keys a curated craft is recognised by: its name and each alias with the generic words
 * taken out ("Kanchipuram silk weaving" is "kanchipuram"; "Kovai Kora cotton" is "kovai kora").
 */
export function craftKeys(craft: string, aliases: readonly string[]): string[] {
  const keys = [craft.replace(/\([^)]*\)/g, " "), ...aliases].map((name) =>
    words(name)
      .filter((word) => !GENERIC_CRAFT_WORDS.has(word))
      .join(" "),
  );
  return [...new Set(keys.filter((key) => key.length >= 3))];
}

/** Whether a text names a curated craft by one of its keys or a spelling of one. */
export function mentionsCraft(text: string, craft: string, aliases: readonly string[]): boolean {
  return craftKeys(craft, aliases).some((key) => spellingsOf(key).some((spelling) => hasPhrase(text, spelling)));
}

/**
 * The plan's words as the drawer shows them ("Looking for"): one spelling per thing (ajrakh, not
 * ajrakh, ajrak and ajarakh), then the first few related words.
 */
export function planTerms(mustTerms: readonly string[], expandTerms: readonly string[], related = 3): string[] {
  const out: string[] = [];
  const seen = (term: string) => {
    const group = spellingsOf(term).map((spelling) => normalizeText(spelling));
    return out.some((known) => group.includes(normalizeText(known)) || spellingsOf(known).some((spelling) => normalizeText(spelling) === normalizeText(term)));
  };
  for (const term of mustTerms) if (!seen(term)) out.push(term);
  let added = 0;
  for (const term of expandTerms) {
    if (added >= related) break;
    if (seen(term)) continue;
    out.push(term);
    added += 1;
  }
  return out;
}
