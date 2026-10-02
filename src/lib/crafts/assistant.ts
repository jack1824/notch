import { bracketedPlaceholders, PLACEHOLDER } from "./placeholders";
import type { CraftDoc } from "./types";

// "The Assistant can help structure notes but never fills in motif meanings or process
// details" (docs/SCREENS.md §19, line 263; CraftDoc.dc.html:52; docs/mockups/README-v2.md,
// lines 47-48; docs/BRANCH_AI_PLAN.md §7.1, rule 5: "never invent meanings of motifs"). The
// deterministic guard for that rule, for the AI layer to run on every Assistant edit of a
// craft study before the student sees it. `before` is the student's version, `after` the
// Assistant's.
//
// What the Assistant may do: move, split and title the student's process notes, and tidy
// case and punctuation. Everything else is checked field by field:
// - Locked (reason "locked"): the study's ids and date, the craft, region and cluster, every
//   artisan (name, role, credit and above all consent, which only the student records), the
//   motifs' photos, and photos on steps that were not in the study. Tidying case and
//   punctuation in a text field is allowed; any other change is not. Artisans and motifs the
//   Assistant removes count as changes too.
// - Text, by whole sentences (reason "new" when a sentence is not the student's anywhere,
//   "moved" when it is the student's but from a field it may not come from). A sentence must
//   be a whole sentence of the student's, so a fragment cut out of "We asked if the peacock
//   means love and they said no" does not pass:
//   - step notes: from any step's notes, so notes can be split and moved, but a sentence the
//     student wrote under a titled step stays under that title while the title is still on
//     the page (rotating notes between the student's steps is caught);
//   - tools and materials: from tools or any step's notes;
//   - design interventions: only from the interventions (the student's ideas never pass as the
//     artisans' words, and the other way round);
//   - a motif's name and meaning as told: only from that same motif (the motif at the same
//     place in the list), so meanings cannot be swapped, moved in from the interventions or
//     written for a new motif.
// - Step titles (reason "new"): the Assistant may title a step, but only with words the
//   student wrote in the process notes, tools, step titles or the craft's name, in any form
//   ("Soaking" from "they soak the cloth"), and the same numbers. Short joining words ("and",
//   "of", "the") are always allowed.
//
// Comparison ignores case and punctuation. Placeholders the student had, and the mockup's own
// (placeholders.ts), are left out of the comparison; any other bracketed text the Assistant
// writes is checked like any other words, so a "placeholder" cannot carry an invented detail.

/** Lowercase letters and digits only, single spaces. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A text as its sentences, each with what follows it, so a sentence can be taken out and the rest kept as written. */
function pieces(text: string): { sentence: string; separator: string }[] {
  const parts = text.split(/((?<=[.!?])\s+|\n+)/);
  const out: { sentence: string; separator: string }[] = [];
  for (let i = 0; i < parts.length; i += 2) out.push({ sentence: parts[i], separator: parts[i + 1] ?? "" });
  return out;
}

/** The placeholders that are left out of the comparison: the mockup's, and every one the student's version holds. */
function knownPlaceholders(before: CraftDoc): string[] {
  const texts = [
    before.craft,
    before.region,
    before.cluster,
    before.tools,
    before.interventions,
    ...before.artisans.flatMap((artisan) => [artisan.name, artisan.role, artisan.credit_as]),
    ...before.steps.flatMap((step) => [step.title, step.notes]),
    ...before.motifs.flatMap((motif) => [motif.name, motif.meaning_as_told]),
  ];
  const known = new Set<string>(Object.values(PLACEHOLDER));
  for (const text of texts) for (const placeholder of bracketedPlaceholders(text)) known.add(placeholder);
  // Longest first, so a longer placeholder is never cut by a shorter one inside it.
  return [...known].sort((a, b) => b.length - a.length);
}

export type InventionReason = "new" | "moved" | "locked";

export interface Invention {
  /** "steps.2.notes", "motifs.0.meaning_as_told", "artisans.1.consent", "visited_on". */
  field: string;
  /**
   * What the Assistant wrote there that is not the student's: the first such sentence
   * (lowercase, without punctuation), or for a locked field the value it wrote ("true" for a
   * consent it switched on, "" for something it removed).
   */
  sentence: string;
  /** "new": not in the student's writing. "moved": the student's, from another field. "locked": the Assistant may not change it. */
  reason: InventionReason;
}

/** Joining words a step title may always use. */
const TITLE_GLUE = new Set(["a", "an", "and", "the", "of", "in", "on", "with", "for", "to", "by", "from", "at", "into", "onto", "or", "then", "before", "after"]);

/** A word's simple forms, so "soaking", "soaked" and "soaks" all meet "soak". */
function forms(word: string): string[] {
  const out = [word];
  const cut = (n: number, add = "") => {
    const stem = word.slice(0, -n);
    // "dried" → "dr" + "y": the form is checked, not the stem.
    if ((stem + add).length < 3) return;
    out.push(stem + add);
    // "dipping" → "dipp" → "dip"
    if (add === "" && stem.length >= 4 && stem.at(-1) === stem.at(-2) && !/[aeiou]/.test(stem.at(-1) ?? "")) out.push(stem.slice(0, -1));
  };
  if (word.endsWith("ing")) {
    cut(3);
    cut(3, "e");
  }
  if (word.endsWith("ied") || word.endsWith("ies")) cut(3, "y");
  if (word.endsWith("ed")) {
    cut(2);
    cut(1);
  }
  if (word.endsWith("es")) cut(2);
  if (word.endsWith("s")) cut(1);
  return out;
}

/** The guard's view of the student's version: every pool a field may draw from. */
class StudentWriting {
  readonly known: string[];
  /** Every sentence the student wrote anywhere, to tell "moved" from "new". */
  readonly all = new Set<string>();
  /** Each step's sentences, by step. */
  readonly stepSentences: Set<string>[];
  readonly stepTitles: string[];
  readonly tools: Set<string>;
  readonly interventions: Set<string>;
  readonly motifNames: Set<string>[];
  readonly motifMeanings: Set<string>[];
  readonly titleWords = new Set<string>();

  constructor(readonly doc: CraftDoc) {
    this.known = knownPlaceholders(doc);
    this.stepSentences = doc.steps.map((step) => this.collect(step.notes));
    this.stepTitles = doc.steps.map((step) => this.key(step.title));
    this.tools = this.collect(doc.tools);
    this.interventions = this.collect(doc.interventions);
    this.motifNames = doc.motifs.map((motif) => this.collect(motif.name));
    this.motifMeanings = doc.motifs.map((motif) => this.collect(motif.meaning_as_told));
    for (const text of [doc.craft, doc.region, doc.cluster]) this.collect(text);
    for (const artisan of doc.artisans) for (const text of [artisan.name, artisan.role, artisan.credit_as]) this.collect(text);
    const vocabulary = [doc.craft, doc.tools, ...doc.steps.flatMap((step) => [step.title, step.notes])];
    for (const word of normalize(vocabulary.map((text) => this.mask(text)).join(" ")).split(" ")) {
      if (word) for (const form of forms(word)) this.titleWords.add(form);
    }
  }

  /**
   * The text with each placeholder that is left out of the comparison stood in for by one
   * private-use character, which normalize() drops. Masking before splitting into sentences
   * keeps a placeholder with a full stop inside ("[Notes: dye. Number of dips]") whole.
   */
  mask(text: string): string {
    let rest = text;
    this.known.forEach((placeholder, i) => {
      rest = rest.split(placeholder).join(String.fromCharCode(0xe000 + i));
    });
    return rest;
  }

  /** The placeholders put back. */
  unmask(text: string): string {
    let rest = text;
    this.known.forEach((placeholder, i) => {
      rest = rest.split(String.fromCharCode(0xe000 + i)).join(placeholder);
    });
    return rest;
  }

  /** A short text as it is compared: "" when it is only placeholders or punctuation. */
  key(text: string): string {
    return normalize(this.mask(text));
  }

  /** A text's sentences, added to `all`. */
  private collect(text: string): Set<string> {
    const set = new Set<string>();
    for (const { sentence } of pieces(this.mask(text))) {
      const key = normalize(sentence);
      if (key === "") continue;
      set.add(key);
      this.all.add(key);
    }
    return set;
  }

  /** "new" or "moved" for a sentence that failed its field's check. */
  reasonFor(key: string): InventionReason {
    return this.all.has(key) ? "moved" : "new";
  }

  /** Whether a step title uses only the student's words. */
  titleIsOwn(title: string): boolean {
    const key = this.key(title);
    if (key === "" || this.stepTitles.includes(key)) return true;
    return key.split(" ").every((word) => TITLE_GLUE.has(word) || forms(word).some((form) => this.titleWords.has(form)));
  }
}

/** Each sentence of a text that may not stay, with why. */
type SentenceCheck = (key: string) => InventionReason | null;

function failing(writing: StudentWriting, text: string, check: SentenceCheck): { key: string; reason: InventionReason }[] {
  const out: { key: string; reason: InventionReason }[] = [];
  for (const { sentence } of pieces(writing.mask(text))) {
    const key = normalize(sentence);
    if (key === "") continue;
    const reason = check(key);
    if (reason !== null) out.push({ key, reason });
  }
  return out;
}

/**
 * The text with the sentences that may not stay taken out; the rest stays as written. A
 * placeholder inside a sentence that is taken out stays, so the student still sees it.
 */
function keepOwn(writing: StudentWriting, text: string, check: SentenceCheck): string {
  const kept = pieces(writing.mask(text))
    .map(({ sentence, separator }) => {
      const key = normalize(sentence);
      if (key === "" || check(key) === null) return sentence + separator;
      const placeholders = sentence.match(/[-]/g);
      return placeholders ? placeholders.join(" ") + separator : "";
    })
    .join("");
  return writing.unmask(kept).replace(/[ \t]+$/gm, "").trim();
}

const from =
  (writing: StudentWriting, ...pools: ReadonlySet<string>[]): SentenceCheck =>
  (key) =>
    pools.some((pool) => pool.has(key)) ? null : writing.reasonFor(key);

/** Where each step's notes may come from (see the header). */
function stepNotesCheck(writing: StudentWriting, after: CraftDoc, index: number): SentenceCheck {
  const title = writing.key(after.steps[index].title);
  const afterTitles = new Set(after.steps.map((step) => writing.key(step.title)));
  const madeByAssistant = !writing.stepTitles.includes(title);
  return (key) => {
    const sources = writing.stepSentences.flatMap((sentences, i) => (sentences.has(key) ? [i] : []));
    if (sources.length === 0) return writing.reasonFor(key);
    const free = sources.some((i) => {
      const own = writing.stepTitles[i];
      return own === "" || own === title || madeByAssistant || !afterTitles.has(own);
    });
    return free ? null : "moved";
  };
}

const LOCKED_FIELDS = ["id", "owner_id", "project_id", "created_at", "visited_on"] as const;
const TIDY_FIELDS = ["craft", "region", "cluster"] as const;
const ARTISAN_TEXT = ["name", "role", "credit_as"] as const;

/** Every photo already in the study: on its steps and its motifs. */
function photosOf(doc: CraftDoc): Set<string> {
  return new Set([...doc.steps.flatMap((step) => step.photo_item_ids), ...doc.motifs.flatMap((motif) => (motif.item_id ? [motif.item_id] : []))]);
}

/**
 * Everything in the Assistant's version (`after`) that the student's version (`before`) does
 * not allow, field by field, in the order of the page. [] when the Assistant only moved,
 * split, titled and tidied the student's own writing.
 */
export function assistantInventions(before: CraftDoc, after: CraftDoc): Invention[] {
  const writing = new StudentWriting(before);
  const found: Invention[] = [];
  const locked = (field: string, value: unknown) => found.push({ field, sentence: value === null || value === undefined ? "" : String(value), reason: "locked" });
  const text = (field: string, value: string, check: SentenceCheck) => {
    const first = failing(writing, value, check)[0];
    if (first) found.push({ field, sentence: first.key, reason: first.reason });
  };

  for (const field of LOCKED_FIELDS) if (after[field] !== before[field]) locked(field, after[field]);
  for (const field of TIDY_FIELDS) if (normalize(after[field]) !== normalize(before[field])) locked(field, after[field]);

  const artisans = Math.max(before.artisans.length, after.artisans.length);
  for (let i = 0; i < artisans; i += 1) {
    const was = before.artisans[i];
    const now = after.artisans[i];
    if (!was || !now) {
      locked(`artisans.${i}`, now?.name ?? "");
      continue;
    }
    for (const key of ARTISAN_TEXT) if (normalize(now[key]) !== normalize(was[key])) locked(`artisans.${i}.${key}`, now[key]);
    if (now.consent !== was.consent) locked(`artisans.${i}.consent`, now.consent);
  }

  const photos = new Set(before.steps.flatMap((step) => step.photo_item_ids));
  after.steps.forEach((step, i) => {
    if (!writing.titleIsOwn(step.title)) found.push({ field: `steps.${i}.title`, sentence: writing.key(step.title), reason: "new" });
    text(`steps.${i}.notes`, step.notes, stepNotesCheck(writing, after, i));
    const added = step.photo_item_ids.find((id) => !photos.has(id));
    if (added !== undefined) locked(`steps.${i}.photo_item_ids`, added);
  });

  text("tools", after.tools, from(writing, writing.tools, ...writing.stepSentences));

  const studyPhotos = photosOf(before);
  const motifs = Math.max(before.motifs.length, after.motifs.length);
  for (let i = 0; i < motifs; i += 1) {
    const was = before.motifs[i];
    const now = after.motifs[i];
    if (!now) {
      locked(`motifs.${i}`, "");
      continue;
    }
    if (was ? now.item_id !== was.item_id : now.item_id !== null && !studyPhotos.has(now.item_id)) locked(`motifs.${i}.item_id`, now.item_id);
    text(`motifs.${i}.name`, now.name, from(writing, writing.motifNames[i] ?? new Set()));
    text(`motifs.${i}.meaning_as_told`, now.meaning_as_told, from(writing, writing.motifMeanings[i] ?? new Set()));
  }

  text("interventions", after.interventions, from(writing, writing.interventions));
  return found;
}

/**
 * The Assistant's version with everything the guard does not allow taken back out: locked
 * fields, artisans and motifs as the student had them (a motif the Assistant added keeps
 * only empty text, so its placeholders show), step titles that are not the student's
 * emptied, and in every text only the sentences that may stay. The same record when nothing
 * was found.
 */
export function withoutInventions(before: CraftDoc, after: CraftDoc): CraftDoc {
  const inventions = assistantInventions(before, after);
  if (inventions.length === 0) return after;
  const writing = new StudentWriting(before);
  const flagged = new Set(inventions.map((invention) => invention.field));
  const has = (prefix: string) => inventions.some((invention) => invention.field === prefix || invention.field.startsWith(`${prefix}.`));

  const photos = new Set(before.steps.flatMap((step) => step.photo_item_ids));
  const motifs = after.motifs.map((motif, i) => {
    const was = before.motifs[i];
    return {
      item_id: flagged.has(`motifs.${i}.item_id`) ? (was?.item_id ?? null) : motif.item_id,
      name: flagged.has(`motifs.${i}.name`) ? (was?.name ?? "") : motif.name,
      meaning_as_told: flagged.has(`motifs.${i}.meaning_as_told`) ? (was?.meaning_as_told ?? "") : motif.meaning_as_told,
    };
  });
  // Motifs the Assistant removed come back.
  for (let i = after.motifs.length; i < before.motifs.length; i += 1) motifs.push({ ...before.motifs[i] });

  const tidy = (field: (typeof TIDY_FIELDS)[number]) => (flagged.has(field) ? before[field] : after[field]);
  return {
    ...after,
    id: before.id,
    owner_id: before.owner_id,
    project_id: before.project_id,
    created_at: before.created_at,
    visited_on: before.visited_on,
    craft: tidy("craft"),
    region: tidy("region"),
    cluster: tidy("cluster"),
    artisans: has("artisans") ? before.artisans.map((artisan) => ({ ...artisan })) : after.artisans,
    tools: flagged.has("tools") ? keepOwn(writing, after.tools, from(writing, writing.tools, ...writing.stepSentences)) : after.tools,
    steps: after.steps.map((step, i) => ({
      title: flagged.has(`steps.${i}.title`) ? "" : step.title,
      notes: flagged.has(`steps.${i}.notes`) ? keepOwn(writing, step.notes, stepNotesCheck(writing, after, i)) : step.notes,
      photo_item_ids: step.photo_item_ids.filter((id) => photos.has(id)),
    })),
    motifs,
    interventions: flagged.has("interventions") ? keepOwn(writing, after.interventions, from(writing, writing.interventions)) : after.interventions,
  };
}
