import * as z from "zod";

// Where sourced answers come from (docs/BRANCH_AI_PLAN.md §7.2, research_partner): Notch's
// own retrieval, never a model's web search. Two kinds of passage reach the model:
// - `craft_sources` rows: a curated reading list a person has checked (GI registry entries,
//   museum records, books confirmed through Open Library, government reports), each with a
//   short passage, a page, a licence and the date it was checked;
// - passages retrieved for one question from open sources (Wikipedia REST, the Met), shaped
//   the same way so the rest of the pipeline treats them alike.
// The model only ever sees a passage's id (S1..Sn), title, publisher, kind and text; the URL
// stays on the server and code attaches it to the answer (passages.ts).

/**
 * What kind of source a passage comes from; the UI shows the label on the source chip. The
 * research agent (src/lib/research) added paper, thesis, video, web_page, place and thesaurus
 * (the research judge report §8): a peer-reviewed or preprint paper, a thesis, a video's
 * description, a page found by web search, a place to visit, and a vocabulary entry (Getty AAT).
 */
export const SOURCE_KINDS = [
  "gi_registry",
  "museum_record",
  "encyclopedia",
  "book",
  "government_report",
  "article",
  "student_note",
  "paper",
  "thesis",
  "video",
  "web_page",
  "place",
  "thesaurus",
] as const;

export type SourceKind = (typeof SOURCE_KINDS)[number];

/** Sentence case, as the source chip writes it. */
export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  gi_registry: "GI registry",
  museum_record: "Museum record",
  encyclopedia: "Encyclopedia",
  book: "Book",
  government_report: "Government report",
  article: "Article",
  student_note: "Your notes",
  paper: "Paper",
  thesis: "Thesis",
  video: "Video",
  web_page: "Web page",
  place: "Place",
  thesaurus: "Thesaurus",
};

/** A calendar date, "2026-10-02". */
const isoDate = z.iso.date();

/** A public web address we can link to: https only, no spaces, no credentials. */
const sourceUrl = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .refine((url) => !/\s/.test(url) && !/^https:\/\/[^/]*@/.test(url), "A source link must be a plain https address");

/** The longest passage we store or send: a few sentences, enough to quote, short enough to check by eye. */
export const MAX_PASSAGE_CHARS = 2_000;

/**
 * One passage of a source, as the server retrieved or curated it. The fields are the
 * `craft_sources` columns (docs/BRANCH_AI_PLAN.md §8 as decided on 2026-10-02) without the
 * row's id and craft.
 */
export const sourcePassageSchema = z.object({
  title: z.string().trim().min(1).max(200),
  url: sourceUrl,
  publisher: z.string().trim().min(1).max(120),
  kind: z.enum(SOURCE_KINDS),
  /** The words a quote is checked against: visible text only, no markup. */
  passage: z.string().trim().min(20).max(MAX_PASSAGE_CHARS),
  /** "p. 42" for a book; null for a web page. */
  page: z.string().trim().max(40).nullable(),
  /** "CC BY-SA 4.0", "CC0", "© Victoria and Albert Museum, London". */
  licence: z.string().trim().min(1).max(120),
  /** When a person last checked the passage against the source (curated), or when it was fetched. */
  checked_on: isoDate,
});

export type SourcePassage = z.infer<typeof sourcePassageSchema>;

/** A `craft_sources` row: a curated passage about one craft. */
export const craftSourceSchema = sourcePassageSchema.extend({
  id: z.string().trim().min(1).max(64),
  /** The craft as the reading list names it: "Dabu printing", "Kanchipuram silk weaving". */
  craft: z.string().trim().min(1).max(80),
});

export type CraftSource = z.infer<typeof craftSourceSchema>;

/**
 * Curated rows whose passages are worth sending for a question about `craft`: same craft,
 * case and spacing ignored. Retrieval proper (ranking, open sources) is the route's job.
 */
export function craftSourcesFor(rows: readonly CraftSource[], craft: string): CraftSource[] {
  const key = craft.trim().toLowerCase().replace(/\s+/g, " ");
  return rows.filter((row) => row.craft.trim().toLowerCase().replace(/\s+/g, " ") === key);
}
