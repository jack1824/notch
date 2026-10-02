import { isResourceId, MAX_RESOURCES, RESOURCE_IDS, type ResourceId } from "../ai/sources/resources";

// The research agent's shapes (the research judge report §1.2, §3 and §5; docs/BRANCH_AI_PLAN.md
// §7.2, research_partner as a design research agent). Shared by the server pipeline and the
// Assistant drawer's research panel, so this file imports nothing from the server.
//
// A run is a fixed pipeline, not a tool-calling loop: a planner on the fast model turns the
// question into a search plan; code searches the sources in parallel, filters, ranks and builds
// typed resource cards from the records only; code reads a few pages for passages; the writer
// (runCapability(research_partner)) writes cited claims, groups and look-closer prompts that code
// checks. The model only ever refers to a resource by its id (R1..R24) and to a passage by its id
// (S1..S12): every title, maker, date, licence, link and picture on a card comes from a record.
// Browser-safe: the only import is the pure id list.

// ---------------------------------------------------------------------------------------
// Resources (cards)
// ---------------------------------------------------------------------------------------

// At most MAX_RESOURCES cards in one run, ids R1..R24 (shared with the writer's checks).

export { isResourceId, MAX_RESOURCES, RESOURCE_IDS, type ResourceId };

/** Where a card came from. The keyed sources are skipped silently until their keys exist. */
export type SourceId =
  | "curated"
  | "vam"
  | "met"
  | "cleveland"
  | "wikipedia"
  | "commons"
  | "openlibrary"
  | "crossref"
  | "web"
  | "youtube"
  | "europeana"
  | "openverse"
  | "links";

export type ResourceKind = "object" | "image" | "craft" | "text" | "paper" | "book" | "video" | "search_link";

/** How much a card is trusted, shown as its tier label and used as a ranking prior. */
export type Tier = "craft_list" | "museum" | "archive" | "scholarly" | "book" | "encyclopedia" | "community" | "web";

/** How the student can get at it, in plain words on the card. */
export type Access = "free" | "free_account" | "borrow" | "library" | "paywalled" | "in_person";

/** What the picture's licence lets the student do with the picture (never the design shown). */
export type ImageUse = "open" | "attribution" | "non_commercial" | "view_only";

/** How a save keeps the picture (judge §1.4, "Rule by source"). */
export type SaveVia = "api_image" | "page_preview" | "link_only";

export type LicenceCode =
  | "CC0"
  | "PDM"
  | "CC-BY"
  | "CC-BY-SA"
  | "CC-BY-NC"
  | "CC-BY-NC-SA"
  | "CC-BY-ND"
  | "CC-BY-NC-ND"
  | "InC"
  | "museum_terms"
  | "public_register"
  | "unknown";

export interface ResourceLicence {
  code: LicenceCode;
  /** "CC0, reuse freely", "© V&A, non-commercial, view on the V&A site". */
  label: string;
  url: string | null;
  imageUse: ImageUse;
}

export interface ResourceImage {
  /** About 800px wide, hotlinked from an allowlisted host, never through next/image. */
  display: string;
  thumb: string;
  width: number | null;
  height: number | null;
  /** The source's terms say to use its own image address and keep no copy (V&A). */
  hotlinkOnly: boolean;
  saveVia: SaveVia;
  /** The picture a save may fetch (api_image only); null otherwise. */
  saveSrc: string | null;
}

export interface Maker {
  /** Exactly as the record writes it. */
  name: string;
  /** "made", "designed", "printed", "photographed"; null when the record gives none. */
  role: string | null;
}

/** What only some kinds of card carry. */
export type KindExtra =
  | {
      type: "object";
      objectType: string | null;
      accession: string | null;
      culture: string | null;
    }
  | {
      type: "image";
      /** A ready attribution: "Rainer Halama, CC BY-SA 4.0, via Wikimedia Commons". */
      attribution: string;
    }
  | {
      type: "craft";
      craft: string;
      region: string;
      /** The checked passage's opening words, as stored; null for a link-only row. */
      quote: string | null;
      /** GI registry facts as the registry gives them; null for other sources. */
      gi: Record<string, string> | null;
      /** "Sources differ": what the other side says, from the curators' note. */
      conflictNote: string | null;
      checkedOn: string;
      page: string | null;
      /** "How to credit this", built from stored fields only. */
      howToCredit: string;
    }
  | {
      type: "text";
      /** "en.wikipedia.org", "khamir.org". */
      site: string;
      /** "web search" for pages Tavily found; null for an encyclopedia. */
      foundVia: string | null;
    }
  | {
      type: "paper";
      /** At most three, then "et al.". */
      authors: string[];
      year: number | null;
      venue: string | null;
      doi: string | null;
      workType: string;
      /** Built by code from the record's metadata, never by a model. */
      cite: { apa: string; harvard: string };
    }
  | {
      type: "book";
      authors: string[];
      year: number | null;
      publisher: string | null;
      isbn: string | null;
      /** "Borrow from the Internet Archive", "In print: check your library". */
      availability: string;
      editionCount: number | null;
      cite: { apa: string; harvard: string };
    }
  | {
      type: "video";
      channel: string;
      published: string | null;
    }
  | {
      type: "search_link";
      archive: string;
      /** What the archive holds, in a line. */
      holds: string;
    };

/** A card as an adapter builds it, before ranking gives it an id. */
export interface ResourceDraft {
  /** Stable across runs: "vam:O132500", "met:445245", "commons:184239815", "doi:10.1080/…". */
  ref: string;
  source: SourceId;
  /** "Victoria and Albert Museum", "Rijksmuseum via Europeana". */
  sourceName: string;
  kind: ResourceKind;
  tier: Tier;
  access: Access;
  title: string;
  /** As the record writes them; [] shows "Maker not recorded". */
  makers: Maker[];
  date: string | null;
  dateRange: { from: number | null; to: number | null } | null;
  place: string | null;
  techniques: string[];
  materials: string[];
  /** A ready credit line from the record's own words. */
  creditLine: string;
  licence: ResourceLicence;
  /** "Design © its maker" on garments and designer objects: a photo's licence never covers the design. */
  designNote: string | null;
  image: ResourceImage | null;
  /** The source the picture came from when it is not the card's own (a craft-list row merged with its record). */
  imageFrom?: SourceId;
  /** https, tracking removed. */
  pageUrl: string;
  /** The source's own words, at most 300 characters. */
  snippet: string | null;
  extra: KindExtra | null;
  /** Whether the read stage may fetch the page for passages. */
  readable: boolean;
  retrievedAt: string;
  cacheUntil: string;
}

/** A ranked card, with its id in this run. */
export interface Resource extends ResourceDraft {
  id: ResourceId;
  score: number;
}

/** One of the student's own Swatchbook items that matches the plan's words (never sent as a resource). */
export interface YourItemCard {
  itemId: string;
  title: string;
  /** The stored picture (/api/files/...), or null for a link or note. */
  imageSrc: string | null;
  /** The plan words it matched. */
  matchedOn: string[];
}

/** A place to go and see, from research_places (verified facts only). */
export interface PlaceCard {
  id: string;
  name: string;
  city: string;
  whatIsThere: string;
  accessRules: string | null;
  contactUrl: string | null;
  sourceUrl: string;
  checkedOn: string;
}

// ---------------------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------------------

export const INTENTS = ["craft", "technique", "history", "designer", "visual", "material", "paper", "place"] as const;
export type Intent = (typeof INTENTS)[number];

/** The scope chips on the question: All · Objects · Images · Read · Watch · Places. */
export const SCOPES = ["all", "objects", "images", "read", "watch", "places"] as const;
export type Scope = (typeof SCOPES)[number];

export const SCOPE_LABELS: Readonly<Record<Scope, string>> = {
  all: "All",
  objects: "Objects",
  images: "Images",
  read: "Read",
  watch: "Watch",
  places: "Places",
};

export interface PlanQueries {
  museums: string | null;
  images: string | null;
  scholarly: string | null;
  books: string | null;
  encyclopedia: string | null;
  video: string | null;
  web: string | null;
}

export interface ResearchPlan {
  /** A short name for the run: "ajrakh". */
  topic: string;
  /** The question in one line. */
  restated: string;
  intent: Intent[];
  /** Any-of: a resource must contain one (spellings included: ajrakh, ajrak). */
  mustTerms: string[];
  /** Spellings, synonyms and related terms used for ranking and passages. */
  expandTerms: string[];
  place: string | null;
  dateFrom: number | null;
  dateTo: number | null;
  /** At most 8 words each; only these words ever leave Notch for a search API. */
  queries: PlanQueries;
  /** A chip row for an ambiguous term (boro, Chettinad, khadi); the search goes on regardless. */
  clarify: { question: string; options: string[] } | null;
  /** Sub-questions the answer must cover or list as not found. */
  covers: string[];
  /** Who made the plan: the fast model, or code when the model was not available. */
  by: "model" | "code";
}

// ---------------------------------------------------------------------------------------
// The written answer (as the drawer shows it)
// ---------------------------------------------------------------------------------------

/** Who to ask about what no source answers (judge §1.3). */
export const WHO = ["artisans", "faculty", "library", "weavers_service_centre", "museum"] as const;
export type Who = (typeof WHO)[number];

export const WHO_LABELS: Readonly<Record<Who, string>> = {
  artisans: "Ask the artisans",
  faculty: "Ask your faculty",
  library: "Ask your library",
  weavers_service_centre: "Ask a Weavers' Service Centre",
  museum: "Ask a museum's textile curator",
};

export interface AnswerClaim {
  about: string;
  text: string;
  /** The passage it cites, S1..S12. */
  sourceId: string;
  /** Checked: word for word in that passage. */
  quote: string;
}

export interface AnswerSource {
  /** S1..S12: the first passage of this source sent. */
  id: string;
  /** Every passage id of this source (two passages from one page are one source). */
  ids: string[];
  title: string;
  url: string;
  publisher: string;
  kindLabel: string | null;
  licence: string | null;
  page: string | null;
  checkedOn: string | null;
  quotes: string[];
  /** The card the passage came from, when it is in this run's resources. */
  resourceId: ResourceId | null;
  /** "Sources differ": the passages of one conflict group, with the curators' note. */
  differs: { group: string; note: string | null } | null;
  /** GI text is the applicant's statement, never a settled fact. */
  applicantStatement: boolean;
}

export interface ResearchAnswer {
  claims: AnswerClaim[];
  sources: AnswerSource[];
  notFound: { question: string; who: Who | null }[];
  groups: { name: string; why: string; resourceIds: ResourceId[]; itemIds: string[] }[];
  lookCloser: { resourceId: ResourceId; prompt: string }[];
  nextQuestions: string[];
  fromYours: { itemId: string; why: string }[];
  /** The ai_actions row that holds the answer, for "Add answer to stage notes" (marks it applied). */
  aiActionId: string | null;
  /** The same request was answered before: served from that row, not counted again. */
  cached?: boolean;
}

// ---------------------------------------------------------------------------------------
// Progress (server-sent events) and the stored run
// ---------------------------------------------------------------------------------------

export type SourceStatus = "ok" | "empty" | "timeout" | "error" | "skipped_budget" | "off";

export interface SourceReport {
  source: SourceId;
  label: string;
  status: SourceStatus;
  count: number;
  ms: number;
}

/** How a run ended. "running" only while it runs. */
export type RunStatus = "running" | "complete" | "partial" | "no_results" | "resources_only" | "stopped" | "failed";

/** Why a run has resources but no written answer. */
export type AnswerSkip =
  | "allowance_used"
  | "daily_answers_used"
  | "off"
  | "busy"
  | "failed"
  | "no_passages_or_resources";

export type ResearchEvent =
  | { type: "run"; runId: string; question: string; scope: Scope; projectId: string | null; stage: string | null; stageLabel: string | null }
  | { type: "plan"; restated: string; terms: string[]; clarify: ResearchPlan["clarify"]; sources: { id: SourceId; label: string }[]; by: ResearchPlan["by"] }
  | { type: "source"; report: SourceReport }
  | { type: "resources"; op: "add"; resources: ResourceDraft[] }
  | { type: "resources"; op: "order"; resources: Resource[] }
  | { type: "yours"; items: YourItemCard[] }
  | { type: "reading"; done: number; total: number; title: string | null; publisher: string | null }
  | { type: "queued"; waitMs: number }
  | { type: "writing"; passages: number }
  | { type: "answer"; answer: ResearchAnswer }
  | { type: "places"; places: PlaceCard[] }
  | {
      type: "done";
      status: Exclude<RunStatus, "running">;
      counted: boolean;
      summary: string;
      /** Monthly Assistant actions left; null when not known. */
      allowanceLeft: number | null;
      /** Why there is no written answer, when there is none. */
      skipped: AnswerSkip | null;
      /** A sentence for the student about the skip or failure; null when there is nothing to say. */
      notice: string | null;
    }
  | { type: "error"; message: string };

/** What a run row keeps in `answer` (research_runs.answer is JSON owned by this module). */
export interface StoredOutcome {
  written: ResearchAnswer | null;
  places: PlaceCard[];
  yours: YourItemCard[];
  skipped: AnswerSkip | null;
  notice: string | null;
  summary: string;
}

/** A run as GET /api/ai/research/[runId] returns it: the reconnect path after a tab switch. */
export interface ResearchSnapshot {
  runId: string;
  question: string;
  scope: Scope;
  projectId: string | null;
  stage: string | null;
  /** The stage's label ("Research and craft study"), for "Saved to ...". */
  stageLabel: string | null;
  status: RunStatus;
  plan: Pick<ResearchPlan, "restated" | "mustTerms" | "expandTerms" | "clarify" | "topic" | "by"> | null;
  resources: Resource[];
  sources: SourceReport[];
  outcome: StoredOutcome | null;
  counted: boolean;
  createdAt: string;
}

/** What the drawer posts to start a run, or to get the answer of a run that had resources only. */
export interface ResearchRequest {
  question: string;
  scope: Scope;
  projectId: string | null;
  stage: string | null;
  /** "Get the answer": write the answer for this run's resources, with no new search. */
  answerFor?: string | null;
}
