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
      title: resource.title,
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
