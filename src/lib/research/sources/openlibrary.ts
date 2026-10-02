import { topicWordsOf, words } from "../aliases";
import { apaCitation, authorFromName, authorList, cleanMakers, harvardCitation } from "../credit";
import { apiJson, query } from "../http";
import { licence } from "../licence";
import type { Access, ResourceDraft } from "../types";
import { arr, num, obj, str } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// Open Library (no key; a User-Agent with a contact, 3 requests a second): the key craft books
// (Varadarajan on ajrakh, Arterburn on Kanchipuram weavers, Rissanen on zero waste). A book is
// kept only when every topic word of the query is in its title or subjects (the search returns
// noise such as "The Story of The Committee of 300"). Covers are hotlinked from
// covers.openlibrary.org; a save is a link with a citation, because Open Library's pages show a
// human-verification wall to servers.

const FIELDS = "key,title,author_name,first_publish_year,publisher,isbn,cover_i,ebook_access,ia,edition_count,subject";

function availability(access: string | null): { access: Access; text: string } {
  switch (access) {
    case "public":
      return { access: "free", text: "Read free online (public domain)" };
    case "borrowable":
      return { access: "borrow", text: "Borrow from the Internet Archive with a free account" };
    case "printdisabled":
      return { access: "library", text: "Borrow with print-disability access, or check your library" };
    default:
      return { access: "library", text: "In print or out of print: check your library" };
  }
}

export function bookCard(doc: Record<string, unknown>, now: number): ResourceDraft | null {
  const key = str(doc.key);
  const title = str(doc.title);
  if (!key || !/^\/works\/OL\d+W$/.test(key) || !title) return null;
  const names = arr(doc.author_name).map(str).filter((name): name is string => name !== null);
  const makers = cleanMakers(names.slice(0, 3).map((name) => ({ name, role: "author" })));
  const year = num(doc.first_publish_year);
  const publisher = arr(doc.publisher).map(str).find(Boolean) ?? null;
  const isbn = arr(doc.isbn).map(str).find((value) => value !== null && /^97[89]\d{10}$/.test(value)) ?? arr(doc.isbn).map(str).find(Boolean) ?? null;
  const cover = num(doc.cover_i);
  const ebook = str(doc.ebook_access);
  const how = availability(ebook);
  const meta = {
    type: "book" as const,
    authors: names.map(authorFromName),
    year,
    title,
    container: null,
    volume: null,
    issue: null,
    pages: null,
    publisher,
    doi: null,
    url: `https://openlibrary.org${key}`,
  };
  const apa = apaCitation(meta);
  return {
    ref: `ol:${key.replace("/works/", "")}`,
    source: "openlibrary",
    sourceName: "Open Library",
    kind: "book",
    tier: "book",
    access: how.access,
    title,
    makers,
    date: year ? String(year) : null,
    dateRange: year ? { from: year, to: year } : null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: apa,
    licence: ebook === "public" ? licence("PDM", { label: "Public domain book" }) : licence("unknown", { label: "Book in copyright, cover from Open Library" }),
    designNote: null,
    image: cover
      ? {
          display: `https://covers.openlibrary.org/b/id/${cover}-M.jpg`,
          thumb: `https://covers.openlibrary.org/b/id/${cover}-S.jpg`,
          width: null,
          height: null,
          hotlinkOnly: true,
          saveVia: "link_only",
          saveSrc: null,
        }
      : null,
    pageUrl: `https://openlibrary.org${key}`,
    snippet: null,
    extra: {
      type: "book",
      authors: authorList(names.map(authorFromName)),
      year,
      publisher,
      isbn,
      availability: how.text,
      editionCount: num(doc.edition_count),
      cite: { apa, harvard: harvardCitation(meta) },
    },
    readable: false,
    ...stamp(now, 7),
  };
}

/** Whether every topic word of the query is in the book's title or subjects. */
export function bookMatches(doc: Record<string, unknown>, q: string): boolean {
  const topic = topicWordsOf(q);
  if (topic.length === 0) return false;
  const have = new Set(words([str(doc.title) ?? "", ...arr(doc.subject).map((subject) => str(subject) ?? "")].join(" ")));
  return topic.every((word) => have.has(word) || have.has(word.replace(/s$/, "")) || have.has(`${word}s`));
}

export const openLibrarySource: SourceAdapter = {
  id: "openlibrary",
  label: "Open Library",
  wants: (_plan, scope) => scope === "all" || scope === "read",
  async search(ctx) {
    const q = queryFor(ctx.plan, "books");
    const url = `https://openlibrary.org/search.json?${query({ q, limit: 10, fields: FIELDS })}`;
    const data = obj(await apiJson({ source: "openlibrary", url, signal: ctx.signal, cacheDays: 7 }, ctx.http));
    return arr(data.docs)
      .map(obj)
      .filter((doc) => bookMatches(doc, q))
      .map((doc) => bookCard(doc, ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .slice(0, Math.min(4, ctx.limit))
      .map((draft): Found => ({ draft }));
  },
};
