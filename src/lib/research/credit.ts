import { cleanPageUrl } from "../page-url";
import type { Maker } from "./types";

// Credit lines and citations for research cards (the research judge report §1.2 and §7.3):
// built only from the record's own fields. Makers appear exactly as recorded; a record that
// says "Unknown", "anonymous" or nothing shows "Maker not recorded", never a guess. Citations
// (APA 7 and Harvard, plain text) are formatted by code from the metadata, never by a model.

export const MAKER_NOT_RECORDED = "Maker not recorded";

const UNKNOWN_MAKER = /^(unknown|anonymous|anon\.?|not recorded|unidentified|n\/?a|-+)$/i;

/** A maker as recorded, or null when the record says nothing real ("Unknown", "Anonymous", empty). */
export function cleanMaker(name: string | null | undefined): string | null {
  const text = plain(name ?? "");
  if (!text || UNKNOWN_MAKER.test(text)) return null;
  return text.slice(0, 120);
}

/** The makers that are real names, each once, in order. */
export function cleanMakers(makers: readonly { name: string | null | undefined; role?: string | null }[]): Maker[] {
  const seen = new Set<string>();
  const out: Maker[] = [];
  for (const maker of makers) {
    const name = cleanMaker(maker.name);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const role = plain(maker.role ?? "").toLowerCase() || null;
    out.push({ name, role: role ? role.slice(0, 40) : null });
  }
  return out;
}

/** "Ismail Mohammad Khatri, made" or "Maker not recorded". */
export function makerLine(makers: readonly Maker[]): string {
  if (makers.length === 0) return MAKER_NOT_RECORDED;
  const first = makers.slice(0, 2).map((maker) => (maker.role ? `${maker.name}, ${maker.role}` : maker.name));
  return makers.length > 2 ? `${first.join("; ")} and ${makers.length - 2} more` : first.join("; ");
}

/** Text without tags, entities decoded, spaces collapsed. For record fields that carry HTML (Commons Artist). */
export function plain(text: string): string {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

/** Text cut at a word boundary to at most `max` characters, with "…" when cut. */
export function clipText(text: string | null | undefined, max: number): string | null {
  const value = plain(text ?? "");
  if (!value) return null;
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** An https address without tracking or fragment, or null for anything else. */
export function httpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.startsWith("//") ? `https:${value}` : value);
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return cleanPageUrl(url);
  } catch {
    return null;
  }
}

/** The host of an address without "www.", for "found on khamir.org". */
export function siteOf(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}

/** A Commons or Openverse attribution: "Rainer Halama, CC BY-SA 4.0, via Wikimedia Commons". */
export function imageAttribution(author: string | null, licenceName: string, via: string): string {
  const who = cleanMaker(author) ?? "Author not recorded";
  return `${who}, ${licenceName}, via ${via}`;
}

// ---------------------------------------------------------------------------------------
// Citations
// ---------------------------------------------------------------------------------------

export interface CitationAuthor {
  given: string | null;
  family: string;
}

export interface CitationMeta {
  type: "article" | "book" | "chapter" | "thesis" | "other";
  authors: CitationAuthor[];
  year: number | null;
  title: string;
  /** Journal, or the book a chapter is in. */
  container: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  publisher: string | null;
  doi: string | null;
  url: string | null;
}

const TITLES = /^(dr|prof|professor|mr|mrs|ms|miss|shri|smt|sri)\.?\s+/i;

function initials(given: string | null): string {
  if (!given) return "";
  return given
    .replace(TITLES, "")
    .split(/[\s]+/)
    .filter(Boolean)
    .map((name) =>
      name
        .split("-")
        .map((part) => (part ? `${part[0].toUpperCase()}.` : ""))
        .join("-"),
    )
    .join(" ");
}

/** "Edwards, E. M." (APA) */
function apaName(author: CitationAuthor): string {
  const i = initials(author.given);
  return i ? `${author.family}, ${i}` : author.family;
}

/** "Edwards, E.M." (Harvard) */
function harvardName(author: CitationAuthor): string {
  const i = initials(author.given).replace(/\s+/g, "");
  return i ? `${author.family}, ${i}` : author.family;
}

function apaAuthors(authors: readonly CitationAuthor[]): string {
  const list = authors.slice(0, 20).map(apaName);
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(", ")}, & ${list.at(-1)}`;
}

function harvardAuthors(authors: readonly CitationAuthor[]): string {
  const list = authors.map(harvardName);
  if (list.length === 0) return "";
  if (list.length > 3) return `${list[0]} et al.`;
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
}

function end(text: string): string {
  return /[.?!]$/.test(text) ? text : `${text}.`;
}

function doiLink(doi: string | null): string | null {
  return doi ? `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}` : null;
}

/** An APA 7 reference as plain text (no italics). */
export function apaCitation(meta: CitationMeta): string {
  const who = apaAuthors(meta.authors);
  const year = `(${meta.year ?? "n.d."})`;
  const title = end(plain(meta.title));
  const parts: string[] = [who ? `${end(who)} ${year}.` : `${title} ${year}.`];
  if (who) parts.push(title);
  if (meta.type === "article" && meta.container) {
    let source = plain(meta.container);
    if (meta.volume) source += `, ${meta.volume}`;
    if (meta.issue) source += `(${meta.issue})`;
    if (meta.pages) source += `, ${meta.pages}`;
    parts.push(end(source));
  } else if (meta.type === "chapter" && meta.container) {
    parts.push(end(`In ${plain(meta.container)}${meta.pages ? ` (pp. ${meta.pages})` : ""}`));
    if (meta.publisher) parts.push(end(plain(meta.publisher)));
  } else if (meta.publisher) {
    parts.push(end(plain(meta.publisher)));
  }
  const link = doiLink(meta.doi) ?? meta.url;
  if (link) parts.push(link);
  return parts.join(" ");
}

/** A Harvard reference as plain text (no italics). */
export function harvardCitation(meta: CitationMeta): string {
  const who = harvardAuthors(meta.authors);
  const year = `(${meta.year ?? "n.d."})`;
  const title = plain(meta.title);
  const head = who ? `${who} ${year}` : `${title} ${year}`;
  const parts: string[] = [];
  if (meta.type === "article") {
    let line = who ? `${head} '${title}'` : head;
    if (meta.container) line += `, ${plain(meta.container)}`;
    if (meta.volume) line += `, ${meta.volume}`;
    if (meta.issue) line += `(${meta.issue})`;
    if (meta.pages) line += `, pp. ${meta.pages}`;
    parts.push(end(line));
  } else if (meta.type === "chapter") {
    let line = who ? `${head} '${title}'` : head;
    if (meta.container) line += `, in ${plain(meta.container)}`;
    if (meta.publisher) line += `. ${plain(meta.publisher)}`;
    if (meta.pages) line += `, pp. ${meta.pages}`;
    parts.push(end(line));
  } else {
    parts.push(end(who ? `${head} ${title}` : head));
    if (meta.publisher) parts.push(end(plain(meta.publisher)));
  }
  const doi = doiLink(meta.doi);
  if (doi) parts.push(`doi:${doi.replace("https://doi.org/", "")}.`);
  else if (meta.url) parts.push(`Available at: ${meta.url}.`);
  return parts.join(" ");
}

/** The card's author list: at most three names as given, then "et al.". */
export function authorList(authors: readonly CitationAuthor[]): string[] {
  const names = authors.map((author) => (author.given ? `${author.given.replace(TITLES, "")} ${author.family}` : author.family).trim());
  return names.length > 3 ? [...names.slice(0, 3), "et al."] : names;
}

/** A plain-name author ("Timo Rissanen") as a citation author: the last word is the family name. */
export function authorFromName(name: string): CitationAuthor {
  const parts = plain(name).split(" ").filter(Boolean);
  if (parts.length <= 1) return { given: null, family: parts[0] ?? name };
  return { given: parts.slice(0, -1).join(" "), family: parts.at(-1)! };
}
