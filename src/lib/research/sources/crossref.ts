import { apaCitation, authorList, clipText, harvardCitation, plain, type CitationMeta } from "../credit";
import { apiJson, query } from "../http";
import { isCreativeCommons, licence, licenceFromUri } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, num, obj, str } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// Crossref (no key; Notch's contact in the User-Agent, never an email; one request at a time):
// papers and chapters with their DOIs, now the papers source while OpenAlex is off (the user's
// call, 2026-10-03). Citations are formatted by code from the metadata. Abstracts may be under
// the publisher's copyright ("third parties may only republish these abstracts with express
// permission"), so an abstract is shown and sent as a passage only when the work carries a
// Creative Commons licence; other papers are a typographic card with a link and a citation.

const SELECT = "DOI,title,author,issued,container-title,type,volume,issue,page,publisher,license,abstract,URL";

const WORK_TYPES: Readonly<Record<string, { label: string; meta: CitationMeta["type"] }>> = {
  "journal-article": { label: "Journal article", meta: "article" },
  "proceedings-article": { label: "Conference paper", meta: "article" },
  "book-chapter": { label: "Book chapter", meta: "chapter" },
  book: { label: "Book", meta: "book" },
  monograph: { label: "Book", meta: "book" },
  dissertation: { label: "Thesis", meta: "thesis" },
  "posted-content": { label: "Preprint", meta: "article" },
  other: { label: "Chapter or report", meta: "chapter" },
};

/** Work types that are never research reading: standards, datasets, parts of other records, reviews, grants. */
const SKIPPED_TYPES = new Set(["standard", "dataset", "component", "peer-review", "grant", "database", "journal-issue", "journal-volume", "journal"]);

/** Dictionary headwords ("block print, n.") and health studies (weavers' tobacco use) are off a design question. */
const OFF_TOPIC_TITLE = /,\s*(n|v|adj|adv)\.$|\b(tobacco|hypertension|prevalence|oral health|dental|clinical|patients?|disease|cancer|diabetes|covid|anaemia|anemia|musculoskeletal|occupational health|respiratory)\b/i;

function yearOf(issued: unknown): number | null {
  const parts = arr(obj(issued)["date-parts"]);
  const first = arr(parts[0]);
  return num(first[0]);
}

/** The abstract as plain text: JATS tags out. */
export function abstractText(raw: string | null): string | null {
  if (!raw) return null;
  const text = plain(raw.replace(/<jats:title>[^<]*<\/jats:title>/g, " "));
  return text.length >= 40 ? text : null;
}

export function crossrefCard(item: Record<string, unknown>, now: number): { draft: ResourceDraft; abstract: string | null } | null {
  const doi = str(item.DOI);
  const title = plain(arr(item.title).map(str).find(Boolean) ?? "");
  if (!doi || !title || !/^10\.\d{4,9}\/\S+$/.test(doi)) return null;
  if (SKIPPED_TYPES.has(str(item.type) ?? "") || OFF_TOPIC_TITLE.test(title)) return null;
  const authors = arr(item.author)
    .map(obj)
    .map((author) => ({ given: str(author.given), family: str(author.family) ?? str(author.name) ?? "" }))
    .filter((author) => author.family);
  const year = yearOf(item.issued);
  const venue = arr(item["container-title"]).map(str).find(Boolean) ?? null;
  const type = WORK_TYPES[str(item.type) ?? "other"] ?? WORK_TYPES.other;
  const licenceUri = arr(item.license).map((entry) => str(obj(entry).URL)).find(Boolean) ?? null;
  const rights = licenceUri ? licenceFromUri(licenceUri) : licence("unknown", { label: "Check access through your library" });
  const open = isCreativeCommons(rights.code);
  const meta: CitationMeta = {
    type: type.meta,
    authors,
    year,
    title,
    container: venue,
    volume: str(item.volume),
    issue: str(item.issue),
    pages: str(item.page),
    publisher: str(item.publisher),
    doi,
    url: null,
  };
  const apa = apaCitation(meta);
  const abstract = open ? abstractText(str(item.abstract)) : null;
  const draft: ResourceDraft = {
    ref: `doi:${doi.toLowerCase()}`,
    source: "crossref",
    sourceName: venue ? `${venue}, via Crossref` : "Crossref",
    kind: "paper",
    tier: "scholarly",
    access: open ? "free" : "library",
    title,
    makers: authors.slice(0, 3).map((author) => ({ name: author.given ? `${author.given} ${author.family}` : author.family, role: "author" })),
    date: year ? String(year) : null,
    dateRange: year ? { from: year, to: year } : null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: apa,
    licence: open ? rights : licence("unknown", { label: "Paper, check access through your library" }),
    designNote: null,
    image: null,
    pageUrl: `https://doi.org/${doi}`,
    snippet: clipText(abstract, 300),
    extra: {
      type: "paper",
      authors: authorList(authors),
      year,
      venue,
      doi,
      workType: type.label,
      cite: { apa, harvard: harvardCitation(meta) },
    },
    readable: false,
    ...stamp(now, 7),
  };
  return { draft, abstract };
}

export const crossrefSource: SourceAdapter = {
  id: "crossref",
  label: "Crossref",
  wants: (_plan, scope) => scope === "all" || scope === "read",
  async search(ctx) {
    const url = `https://api.crossref.org/works?${query({
      "query.bibliographic": queryFor(ctx.plan, "scholarly"),
      rows: 10,
      select: SELECT,
    })}`;
    const data = obj(await apiJson({ source: "crossref", url, signal: ctx.signal, cacheDays: 7 }, ctx.http));
    const found: Found[] = [];
    for (const item of arr(obj(data.message).items)) {
      const card = crossrefCard(obj(item), ctx.now);
      if (!card) continue;
      found.push({
        draft: card.draft,
        passage: card.abstract ? { text: card.abstract, kind: "paper", licence: card.draft.licence.label, page: null } : undefined,
      });
    }
    return found.slice(0, Math.min(6, ctx.limit));
  },
};
