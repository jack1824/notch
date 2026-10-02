import type { Access, ResearchSnapshot, Resource, ResourceDraft, ResourceKind, RunStatus, SourceReport, Tier } from "./types";

// The words the research panel shows (sentence case, plain, no em dashes), from the research
// judge report §1.2 and §6. Pure and browser-safe, so the panel and its tests share them.

export const KIND_LABELS: Readonly<Record<ResourceKind, string>> = {
  object: "Object",
  image: "Photo",
  craft: "Craft list",
  text: "Reading",
  paper: "Paper",
  book: "Book",
  video: "Video",
  search_link: "Look further",
};

/** The wide view's filters, by kind. */
export const KIND_FILTER_LABELS: Readonly<Record<ResourceKind, string>> = {
  object: "Objects",
  image: "Photos",
  craft: "Craft list",
  text: "Reading",
  paper: "Papers",
  book: "Books",
  video: "Videos",
  search_link: "Look further",
};

export const TIER_LABELS: Readonly<Record<Tier, string>> = {
  craft_list: "Notch's craft list, checked",
  museum: "Museum record",
  archive: "Archive record",
  scholarly: "Paper",
  book: "Book",
  encyclopedia: "Encyclopedia",
  community: "Community upload",
  web: "Web page",
};

export const ACCESS_LABELS: Readonly<Record<Access, string>> = {
  free: "Free to read",
  free_account: "Free with an account",
  borrow: "Borrow online",
  library: "Through your library",
  paywalled: "Paywalled, ask your library",
  in_person: "Visit in person",
};

/** The small label over a card's title: its kind and where it stands ("Museum record", "Community upload"). */
export function cardLabel(resource: Pick<ResourceDraft, "kind" | "tier" | "extra">): string {
  if (resource.kind === "craft" && resource.extra?.type === "craft" && resource.extra.gi) return "GI registry, applicant's statement";
  if (resource.kind === "paper" && resource.extra?.type === "paper") return resource.extra.workType;
  if (resource.kind === "text") return TIER_LABELS[resource.tier];
  if (resource.kind === "image") return resource.tier === "community" ? "Photo, community upload" : "Photo";
  if (resource.kind === "object") return TIER_LABELS[resource.tier];
  return KIND_LABELS[resource.kind];
}

/** The scope chips' buttons, in order. */
export const RESEARCH_SCOPES = ["all", "objects", "images", "read", "watch", "places"] as const;

/** "V&A 12", "The Met did not answer": a source's progress line. */
export function sourceLine(report: SourceReport): string {
  switch (report.status) {
    case "ok":
    case "empty":
      return `${report.label} ${report.count}`;
    case "timeout":
      return `${report.label} took too long`;
    case "error":
      return `${report.label} did not answer`;
    case "skipped_budget":
      return `${report.label} is resting for today`;
    case "off":
      return `${report.label} is off`;
  }
}

/** The sources that did not answer, for "3 sources did not answer: The Met, OpenAlex, Openverse." */
export function silentSources(reports: readonly SourceReport[]): string[] {
  return reports.filter((report) => report.status === "timeout" || report.status === "error").map((report) => report.label);
}

/** "3 sources did not answer: The Met, Open Library and Openverse." */
export function silentLine(labels: readonly string[]): string | null {
  if (labels.length === 0) return null;
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
  return labels.length === 1 ? `1 source did not answer: ${list}.` : `${labels.length} sources did not answer: ${list}.`;
}

/** The one line while a run works, as real progress words. */
export function workingLine(phase: "planning" | "searching" | "reading" | "writing", detail: { sources?: number; pages?: number; passages?: number }): string {
  switch (phase) {
    case "planning":
      return "Planning the search";
    case "searching":
      return detail.sources ? `Searching ${detail.sources} ${detail.sources === 1 ? "source" : "sources"}` : "Searching";
    case "reading":
      return detail.pages ? `Reading ${detail.pages} ${detail.pages === 1 ? "page" : "pages"}` : "Reading";
    case "writing":
      return detail.passages ? `Writing the answer from ${detail.passages} ${detail.passages === 1 ? "passage" : "passages"}` : "Writing the answer";
  }
}

/** "Nothing found in 9 sources for “boro”." */
export function noResultsLine(question: string, sources: number): string {
  return `Nothing found in ${sources} ${sources === 1 ? "source" : "sources"} for "${question.trim()}".`;
}

/** A run's ending for screen readers and the snapshot path. */
export function statusLine(status: RunStatus): string {
  switch (status) {
    case "running":
      return "Still searching";
    case "complete":
      return "Done";
    case "partial":
      return "Done, with some gaps";
    case "no_results":
      return "Nothing found";
    case "resources_only":
      return "Resources only";
    case "stopped":
      return "Stopped. Nothing was counted.";
    case "failed":
      return "That did not work. Try again.";
  }
}

/** "Checked 3 Oct 2026" from an ISO date. */
export function checkedLabel(date: string | null): string | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;
  const value = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return `Checked ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(value)}`;
}

/** The card's data line: date, place and accession, as the record gives them. */
export function dataLine(resource: Pick<ResourceDraft, "date" | "place" | "extra">): string | null {
  const parts = [resource.date, resource.place];
  if (resource.extra?.type === "object" && resource.extra.accession) parts.push(resource.extra.accession);
  const text = parts.filter(Boolean).join(", ");
  return text || null;
}

/**
 * "Save" saves a picture or a link; papers, books and text say what they will keep. A craft-list
 * row merged with its record's picture keeps the picture, so it says "Save".
 */
export function saveLabel(resource: Pick<Resource, "kind"> & { image?: Resource["image"] }): string {
  if (resource.kind === "craft" && resource.image) return "Save";
  return resource.kind === "paper" || resource.kind === "book" || resource.kind === "text" || resource.kind === "craft" ? "Save link" : "Save";
}

/** The cards a snapshot shows in its drawer grid: real cards (no link-outs). */
export function gridResources(resources: readonly Resource[]): Resource[] {
  return resources.filter((resource) => resource.kind !== "search_link");
}

/**
 * The cards the drawer shows first, at most `count`: pictures lead (students look first), up to
 * four of them in rank order, then the best of the rest; the wide view keeps the full ranking.
 */
export function drawerPick(resources: readonly Resource[], count = 6): Resource[] {
  const cards = gridResources(resources);
  const pictures = cards.filter((resource) => resource.image).slice(0, Math.min(4, count));
  const rest = cards.filter((resource) => !pictures.includes(resource)).slice(0, count - pictures.length);
  return [...pictures, ...rest];
}

/** The link-outs ("Look further"). */
export function linkOuts(resources: readonly Resource[]): Resource[] {
  return resources.filter((resource) => resource.kind === "search_link");
}

/** Whether a snapshot is still going. */
export function isRunning(snapshot: Pick<ResearchSnapshot, "status">): boolean {
  return snapshot.status === "running";
}
