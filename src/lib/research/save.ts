import type { ResearchItemFields } from "../store/edits-research";
import { IMAGE_HOSTS } from "./licence";
import type { Resource, SaveVia } from "./types";

// What a one-tap save keeps (the research judge report §1.4): built on the server from the
// resource in the student's own research run, never from what the browser sends. The item keeps
// the resource's page, title, publisher, credit line, licence and reference; its picture comes
// from the API (open licences only, from the source's own image hosts), from the page's preview
// (V&A, YouTube, web pages), or not at all (papers, books, Wikipedia, curated rows), when the
// item is a link with its citation as the credit. The student's note, description and tags
// stay theirs and are never filled in.

export interface ResourceSave {
  fields: ResearchItemFields;
  saveVia: SaveVia;
  imageUrl: string | null;
  imageHosts: readonly string[];
}

const MINOR_WORDS = new Set(["and", "of", "the", "for", "in", "at", "de", "du"]);

/**
 * A record's title without the source named at its end: "Ajrakh process samples, 2006 (V&A)"
 * from the Victoria and Albert Museum is "Ajrakh process samples, 2006". The item's title is
 * what a published page reads out as the picture's name, and the source stays private (it is in
 * the item's credit). A trailing "(...)" goes when it is the source's name or its initials.
 */
export function titleWithoutSource(title: string, sourceName: string | null | undefined): string {
  const match = /^(.*\S)\s*\(([^()]{1,80})\)\s*$/.exec(title);
  if (!match || !sourceName?.trim()) return title;
  const [, rest, inside] = match;
  const name = sourceName.trim().toLowerCase();
  const said = inside.trim().toLowerCase();
  const initials = sourceName
    .split(/[\s,]+/)
    .filter((word) => word && !MINOR_WORDS.has(word.toLowerCase()))
    .map((word) => word[0].toUpperCase())
    .join("");
  const letters = inside.replace(/[^A-Za-z]/g, "").toUpperCase();
  // "(V&A)": capitals only, the first of the source's initials (VAM).
  const isInitials = letters.length >= 2 && letters === inside.replace(/[^A-Za-z]/g, "") && initials.startsWith(letters);
  const isSource = said === name || isInitials;
  return isSource ? rest.replace(/[\s,;:.]+$/, "") : title;
}

/** The credit an item keeps: the record's credit line, with the citation for papers and books. */
function creditOf(resource: Resource): string {
  if (resource.extra?.type === "paper" || resource.extra?.type === "book") return resource.extra.cite.apa;
  return resource.creditLine;
}

export function resourceSave(resource: Resource): ResourceSave {
  const saveVia: SaveVia = resource.kind === "search_link" ? "link_only" : (resource.image?.saveVia ?? (resource.source === "web" || resource.source === "youtube" ? "page_preview" : "link_only"));
  const imageUrl = saveVia === "api_image" ? (resource.image?.saveSrc ?? null) : null;
  return {
    fields: {
      url: resource.pageUrl,
      title: titleWithoutSource(resource.title, resource.sourceName),
      source_label: resource.sourceName,
      credit: creditOf(resource),
      licence: resource.licence.label,
      source_ref: resource.ref,
    },
    saveVia: saveVia === "api_image" && !imageUrl ? "link_only" : saveVia,
    imageUrl,
    imageHosts: IMAGE_HOSTS[resource.imageFrom ?? resource.source] ?? [],
  };
}
