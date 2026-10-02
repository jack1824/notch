import * as z from "zod";
import { checkQuote, normalizeText, quoteProblem } from "../sources/quotes";
import type { CapabilityDef, StudentContext } from "../types";
import {
  blocks,
  clip,
  instructionsFor,
  line,
  NOTE_KINDS,
  noteSchema,
  numbersIn,
  projectPayload,
  uniqueBy,
  uniqueText,
  wordCount,
  type NoteKind,
} from "./shared";
import { WRITING_TARGETS, WRITING_TONES, type WritingTarget } from "./labels";
import { redact, WITHHELD, withheldNamesSchema, withholdNames } from "./withhold";

export { WITHHELD, withholdNames };

// writing (docs/BRANCH_AI_PLAN.md §7.2): a draft in the student's own voice from their notes,
// with what it was based on, marked as a draft until the student edits it. Code checks that
// every based_on quote is word for word in the student's own writing and that the draft fits
// the target's length. Names the student may not publish (artisans without recorded consent)
// are taken out of everything sent (notes, their labels, the project's title and description,
// the request) and again from the draft and the AI log's line (withhold.ts).
//
// A draft may not add facts: check() also flags any test outcome ("confirmed", "colourfast")
// or number the student's own words do not have (inventedFacts, patch 04 of the spike), so the
// one repair call takes them out; a draft that still has them fails rather than reaching her.
//
// The draft draws only on the notes the route sends in input.notes (the stage notes, the
// profile, and the notes of saved items the student picked, as kind "item"), never on every
// saved item: the store cannot tell a note the student wrote from a caption saved with a pin,
// and a request has to stay a few thousand tokens. Each note is cut to MAX_NOTE_CHARS and the
// notes together to NOTES_BUDGET; the quote checks run on exactly the text sent.

// The targets and tones live in labels.ts (client-safe, for the drawer).
export { WRITING_TARGETS, WRITING_TONES, type WritingTarget };

const TARGET_KEYS = Object.keys(WRITING_TARGETS) as [WritingTarget, ...WritingTarget[]];

/** How far over the target's word limit a draft may run before the check asks for a shorter one. */
export const WORD_SLACK = 1.2;

/** A note is cut to about this many characters when sent. */
export const MAX_NOTE_CHARS = 4_000;
/** The notes sent with one request, together, in characters; notes past it are left out. */
export const NOTES_BUDGET = 24_000;
/** The project's description is cut to about this many characters. */
const PROJECT_CHARS = 2_000;

export const writingInput = z.object({
  target: z.enum(TARGET_KEYS),
  tone: z.enum(WRITING_TONES).default("plain"),
  /** The student's own writing the draft may use: stage notes, the profile, item notes. */
  notes: z.array(noteSchema).min(1).max(40),
  /** What the student adds in their own words: "shorter", "for Instagram". */
  request: z.string().trim().max(500).nullable().default(null),
  /**
   * People the draft must not name: artisans without recorded consent (docs/BRANCH_AI_PLAN.md
   * §4.5), each a name or { name, role }. Replaced before anything is sent, and again in the
   * draft and the summary (withhold.ts).
   */
  withheld_names: withheldNamesSchema,
});

export type WritingInput = z.infer<typeof writingInput>;

export const writingOutput = z.object({
  draft: line(2_500).describe("One draft in the student's voice, first person, within request.max_words."),
  based_on: z
    .array(
      z.object({
        kind: z.enum(NOTE_KINDS),
        ref: z.string().min(1).max(100).describe("The note's ref, copied from material.notes."),
        quote: line(300).describe("3 to 30 words copied exactly from that note's text, one continuous span."),
      }),
    )
    .max(10),
  gaps: z.array(line(200)).max(4).describe("What the notes do not support yet, for the student to add or check."),
  placeholders_kept: z
    .array(line(120))
    .max(10)
    .describe("Square-bracket placeholders from the notes that the draft keeps as written."),
});

export type WritingOutput = z.infer<typeof writingOutput>;

const RULES = `
Draft the piece of writing request.target names (a concept note, design statement, caption, bio or chapter intro) for the student to edit. It is a draft, never the final text.

- Write in the student's voice: first person, plain and specific, in request.tone, reusing their own words and terms from material.notes. If they ask for a style ("sound like Vogue"), stay plain and keep their claims as they made them.
- Stay within request.max_words. One draft only, no title, no hashtags unless the target is a caption and the notes use them.
- Use only what the notes say. Never add facts, achievements, awards, internships, places, numbers, dates, people or craft details the notes do not give. Where something is missing, leave a placeholder in square brackets, such as [date], and name it in gaps.
- Keep every square-bracket placeholder from the notes that you use, such as [as told by the artisan] or ${WITHHELD}, exactly as written, and list each in placeholders_kept. Never fill one in. Never say what a motif means unless the notes say it.
- Credit artisans, clusters and crafts exactly as the notes do.
- Soften claims the notes do not back up ("zero impact", "fully sustainable") to what they do support, and add a gap asking for the evidence.
- Never report a test result or outcome the notes do not state: a test the notes call finished is finished, not passed, confirmed, colourfast or proven.
- Use the numbers the notes give, as they give them. Never add a number (a count, size, price, percentage or year) the notes do not give.
- based_on: 1 to 10 entries. Each has the kind and ref of one note in material.notes and a quote of 3 to 30 words copied exactly from that note's text, as one continuous span with no ellipsis.
- gaps: up to 4 short things the student could add or check.
`;

/** One piece of the student's own writing, as the model sees it and as quotes are checked against. */
interface OwnText {
  kind: NoteKind;
  ref: string;
  label: string;
  text: string;
}

/**
 * Everything the student wrote that the draft may draw on, as sent: the notes in the input and
 * the project's title and description, with withheld names taken out of the words and the
 * labels. Pieces with the same kind and ref are joined. Each note is cut to MAX_NOTE_CHARS and
 * notes past NOTES_BUDGET are left out. The quote checks run against exactly this.
 */
export function studentTexts(input: WritingInput, ctx: StudentContext): OwnText[] {
  const names = input.withheld_names;
  const pieces: OwnText[] = input.notes.map((note) => ({ ...note, text: clip(note.text, MAX_NOTE_CHARS) }));
  if (ctx.project) {
    pieces.push({
      kind: "project",
      ref: ctx.project.id,
      label: "Project description",
      text: [ctx.project.title, clip(ctx.project.description, PROJECT_CHARS)].filter(Boolean).join("\n"),
    });
  }
  const joined = new Map<string, OwnText>();
  let budget = NOTES_BUDGET;
  for (const piece of pieces) {
    if (piece.text.trim() === "") continue;
    if (piece.text.length > budget) continue;
    budget -= piece.text.length;
    const key = `${piece.kind}:${piece.ref}`;
    const text = withholdNames(piece.text, names);
    const known = joined.get(key);
    if (known) known.text = `${known.text}\n\n${text}`;
    else joined.set(key, { ...piece, label: withholdNames(piece.label, names), text });
  }
  return [...joined.values()];
}

function findText(texts: readonly OwnText[], kind: string, ref: string): OwnText | undefined {
  return texts.find((text) => text.kind === kind && text.ref === ref);
}

// ---------------------------------------------------------------------------------------
// Invented facts (spike 2026-10-03, patch 04). gpt-oss-120b turned "four natural dye tests
// finished" into "confirming colourfastness under wet conditions": a result the student never
// reported. check() flags every test outcome and every number in the draft that her own words
// (the notes and project as sent, the labels, her request) do not have, for the one repair.

/**
 * Words that report how a test came out. Each is allowed in a draft only when the student's own
 * words use the same claim (her note says "passed the wash test", so the draft may too).
 */
export const OUTCOME_CLAIMS: readonly { claim: string; pattern: RegExp }[] = [
  // Reported forms only: "I still need to confirm the durability" (a 120b draft in the re-run)
  // is a gap, not a result, so the bare verbs ("confirm", "verify", "certify") are not claims.
  { claim: "confirmed", pattern: /\bconfirm(?:s|ed|ing)\b/i },
  { claim: "proven", pattern: /\bprov(?:en|ed|es|ing)\b/i },
  // "passes" alone is weave talk ("the weft passes over two warps"): only near a test or check.
  { claim: "passed", pattern: /\bpass(?:ed|es)\b(?=[^.!?\n]{0,60}\b(?:tests?|checks?|wash(?:es|ing)?|rub)\b)|\b(?:tests?|checks?)\b[^.!?\n]{0,60}\bpass(?:ed|es)\b/i },
  { claim: "certified", pattern: /\bcertifi(?:ed|es)\b/i },
  { claim: "verified", pattern: /\bverifi(?:ed|es)\b/i },
  { claim: "guaranteed", pattern: /\bguarantee(?:s|d)\b/i },
  { claim: "colourfast", pattern: /\bcolou?r[- ]?fast(?:ness)?\b/i },
  { claim: "washfast", pattern: /\bwash[- ]?fast(?:ness)?\b/i },
  { claim: "lightfast", pattern: /\blight[- ]?fast(?:ness)?\b/i },
  { claim: "shrink-proof", pattern: /\bshrink[- ]?(?:proof|resistant)\b/i },
  { claim: "waterproof", pattern: /\bwater[- ]?(?:proof|resistant)\b/i },
];

/** The sentence around a place in a text, cut to about 140 characters, for an issue line. */
function sentenceAt(text: string, at: number): string {
  const before = text.slice(0, at);
  const start = Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? "), before.lastIndexOf("\n"));
  const rest = text.slice(at);
  const stop = rest.search(/[.!?](\s|$)|\n/);
  const sentence = text.slice(start < 0 ? 0 : start + 1, stop < 0 ? text.length : at + stop + 1).trim();
  return clip(sentence, 140);
}

/** Everything the student wrote that a fact in the draft may come from: the notes and project as sent, their labels and her request. */
function ownWords(input: WritingInput, ctx: StudentContext): string {
  const texts = studentTexts(input, ctx);
  return [...texts.flatMap((text) => [text.label, text.text]), input.request ?? ""].join("\n");
}

/**
 * Facts the draft adds that the student's own words do not have: test outcomes ("confirming
 * colourfastness") and numbers ("12 artisans", "three washes"), each as one issue line for the
 * repair call. Empty when every claim and number is hers.
 */
export function inventedFacts(draft: string, input: WritingInput, ctx: StudentContext): string[] {
  const own = ownWords(input, ctx);
  const issues: string[] = [];
  for (const { claim, pattern } of OUTCOME_CLAIMS) {
    const match = pattern.exec(draft);
    if (!match || pattern.test(own)) continue;
    issues.push(
      `The draft says "${sentenceAt(draft, match.index)}": "${claim}" is a test result her notes do not report. Say only what the notes say about tests, or write [result] and add a gap.`,
    );
  }
  const ownNumbers = new Set(numbersIn(own).map((number) => number.key));
  const reported = new Set<string>();
  for (const number of numbersIn(draft)) {
    if (ownNumbers.has(number.key) || reported.has(number.key)) continue;
    reported.add(number.key);
    issues.push(
      `The draft gives the number ${number.token} ("${sentenceAt(draft, number.at)}"), which her notes do not give. Use only her numbers, or write [number] and add a gap.`,
    );
  }
  return issues;
}

/** The word limit for a target. */
export function wordLimit(target: WritingTarget): number {
  return WRITING_TARGETS[target].maxWords;
}

export const writing: CapabilityDef<WritingInput, WritingOutput> = {
  id: "writing",
  // 2: test outcomes and numbers the notes do not give are flagged and repaired (patch 04).
  promptVersion: 2,
  input: writingInput,
  output: writingOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 3_000,
  temperature: 0.7,

  build(input, ctx) {
    const target = WRITING_TARGETS[input.target];
    const project = projectPayload(ctx);
    const material = {
      ...project,
      // The description is one of the notes; the project block keeps only what frames it.
      project: project.project ? { ...project.project, description: null } : null,
      notes: studentTexts(input, ctx),
    };
    const request = {
      task: "Draft this piece in the student's voice from material.notes.",
      target: target.label,
      max_words: target.maxWords,
      tone: input.tone,
      student_adds: input.request,
    };
    return { instructions: instructionsFor(RULES), parts: blocks(material, request, { withheld: input.withheld_names }) };
  },

  check(output, input, ctx) {
    const issues: string[] = [];
    const texts = studentTexts(input, ctx);
    if (output.based_on.length === 0) issues.push("based_on is empty: list at least one note the draft uses, with an exact quote.");
    output.based_on.forEach((basis, i) => {
      const own = findText(texts, basis.kind, basis.ref);
      if (!own) {
        issues.push(`based_on[${i}] names ${basis.kind} "${basis.ref}", which is not in material.notes: use a kind and ref from there.`);
        return;
      }
      const result = checkQuote(basis.quote, own.text);
      if (!result.ok) issues.push(`based_on[${i}].quote ${quoteProblem(result, `the note "${own.label}"`)}.`);
    });
    const limit = wordLimit(input.target);
    const words = wordCount(output.draft);
    if (words > Math.ceil(limit * WORD_SLACK)) {
      issues.push(`The draft has ${words} words; a ${WRITING_TARGETS[input.target].label.toLowerCase()} is at most ${limit}.`);
    }
    issues.push(...inventedFacts(output.draft, input, ctx));
    return issues;
  },

  finish(output, input, ctx) {
    const texts = studentTexts(input, ctx);
    const based_on = uniqueBy(
      output.based_on
        .map((basis) => ({ ...basis, quote: basis.quote.trim() }))
        .filter((basis) => {
          const own = findText(texts, basis.kind, basis.ref);
          return own !== undefined && checkQuote(basis.quote, own.text).ok;
        }),
      (basis) => `${basis.kind}:${basis.ref}:${normalizeText(basis.quote)}`,
    );
    // A name that must not be published never leaves code, whatever the model wrote.
    const names = input.withheld_names;
    const draft = withholdNames(output.draft.trim(), names);
    return redact(
      {
        draft,
        based_on,
        gaps: uniqueText(output.gaps).slice(0, 4),
        placeholders_kept: uniqueText(output.placeholders_kept.map((placeholder) => withholdNames(placeholder, names))).filter((placeholder) =>
          draft.includes(placeholder),
        ),
      },
      names,
    );
  },

  summary(output, input) {
    const label = WRITING_TARGETS[input.target].label;
    const stageRefs = [...new Set(output.based_on.filter((basis) => basis.kind === "stage").map((basis) => basis.ref))];
    const stage = stageRefs.length === 1 ? input.notes.find((note) => note.kind === "stage" && note.ref === stageRefs[0]) : undefined;
    // The AI log can be public ("How AI was used"): a label may name someone, so it is redacted too.
    const from = stage?.label ? withholdNames(stage.label, input.withheld_names) : null;
    // Read by the student in her AI log and by visitors in "How AI was used": no "your".
    return from ? `${label} drafted from the ${from} notes` : `${label} drafted from the student's notes`;
  },
};
