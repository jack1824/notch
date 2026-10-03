// App types, 1:1 with docs/DATA_MODEL.md. Keys stay snake_case, exactly as the Postgres
// columns, so mock data (src/lib/mock) and Supabase rows share one shape and the swap is a
// change of data source only. From M4, the generated src/lib/database.types.ts sits under
// these and they narrow its plain `string` and `Json` columns to the unions below.
//
// Where the data model leaves something open, the choice is noted inline.
//
// The toolkit tables (N2–N6) take their row types from their engines, so the store and the
// engines agree: Repeat (src/lib/repeat), Colorway, WeaveDraft, Sample, CraftDoc, RangePlan,
// Material, Fitting, PrintPartner and PrintExport. range_plans and fittings add owner_id
// (RangePlanRow, FittingRow below). The AI log and the research tables are defined here.

import type { CapabilityId, ProviderId } from "./ai/types";
import type { SourceKind } from "./ai/sources/record";
import type { Fitting } from "./fit/types";
import type { RangePlan } from "./range/types";

/** uuid */
export type UUID = string;
/** timestamptz as ISO 8601, e.g. "2026-09-29T18:30:00+05:30" */
export type Timestamp = string;
/** date as ISO, e.g. "2026-10-14" */
export type DateString = string;
/** "#8E3328" */
export type Hex = string;

/** One named color. Palettes are 1–5 of these (src/lib/palette.ts). */
export interface PaletteColor {
  name: string;
  hex: Hex;
}

// ---------------------------------------------------------------------------------------
// profiles
// ---------------------------------------------------------------------------------------

export type PortfolioTheme = "light" | "dark";

export interface Profile {
  /** = auth.users.id */
  id: UUID;
  /** lowercase, USERNAME_PATTERN, not in RESERVED_USERNAMES (src/lib/constants.ts). Used in /[username]. */
  username: string;
  full_name: string;
  bio: string;
  /**
   * A key: "fashion_design", "textile_design", later other branches ("knitwear_design"). The
   * label comes from disciplineLabel() in src/lib/disciplines. Picks the stage template of new
   * projects and the sidebar's tools (docs/BRANCH_AI_PLAN.md §3).
   */
  discipline: string;
  /** e.g. "Final year" */
  year: string;
  city: string;
  /** "Open to internships from January" */
  available_from: DateString | null;
  portfolio_theme: PortfolioTheme;
  contact_email: string | null;
  instagram: string | null;
  linkedin: string | null;
  created_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// projects
// ---------------------------------------------------------------------------------------

export type ProjectStatus = "active" | "archived";

/** Portfolio generator templates (docs/SCREENS.md §8). Default "editorial". */
export type TemplateId =
  | "editorial"
  | "atelier"
  | "monochrome"
  | "zine"
  | "runway"
  | "archive"
  | "swiss"
  | "craft";

export interface Project {
  id: UUID;
  owner_id: UUID;
  title: string;
  /** unique per owner, used in /[username]/[project] */
  slug: string;
  /** one line */
  description: string;
  /** main hex, used as the Studio accent and for bars */
  color: Hex;
  palette: PaletteColor[];
  template: TemplateId;
  due_date: DateString | null;
  /**
   * How many looks the collection plans, as the student sets it ("6 looks" on Today,
   * Studio.dc.html:126). null leaves it out. Added at M3; DATA_MODEL had no column for it.
   */
  look_count: number | null;
  /** order on the portfolio */
  sort_order: number;
  status: ProjectStatus;
  /** null = not published */
  published_at: Timestamp | null;
  /** faculty verification, later */
  verified_at: Timestamp | null;
  hero_item_id: UUID | null;
  /** The owner's discipline when the project was made; picks its template and tools. */
  discipline: string;
  /** Show "How AI was used" on the public project page (docs/BRANCH_AI_PLAN.md §7.3). */
  show_ai_log: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// project_stages: one row per project per stage, copied from the discipline's stage template
// when the project is made (src/lib/disciplines; 9 for Fashion Design, 8 for Textile Design,
// 7 for the general template), then renamed, skipped, reordered or added to by the student.
// ---------------------------------------------------------------------------------------

/**
 * A stage key: from the template ("brief", "range", "motif") or a custom one. Lowercase
 * letters, digits and underscores; unique within a project; the chapter anchor.
 */
export type StageKey = string;

export interface ChecklistItem {
  label: string;
  done: boolean;
}

export interface ProjectStage {
  id: UUID;
  project_id: UUID;
  stage: StageKey;
  /** The stage name on the Workbench and the chapter name ("Range plan"), editable. */
  label: string;
  /** Added by the student rather than copied from the template. */
  is_custom: boolean;
  /** Skipped stages leave the progress count and the portfolio. */
  skipped_at: Timestamp | null;
  /** 1 to N, the order. */
  position: number;
  /** custom chapter title, e.g. "Wet earth, rust and the first grey sky" */
  title: string | null;
  /** The stage's text and notes, as markdown: the Brief's text, every other stage's notes. */
  body: string | null;
  /** drives the Tape */
  completed_at: Timestamp | null;
  checklist: ChecklistItem[];
  /**
   * Which parts of `body` the Assistant wrote: each block "Add to stage notes" appended (a
   * research answer, a Range Critic note, a draft), word for word, with the action it came
   * from (step 5). A block the student has since edited no longer matches and counts as hers.
   * Never shown on public pages; the Assistant leaves these out of "her own notes".
   */
  assistant_notes: StageAssistantNote[];
}

/** One block of a stage's notes that the Assistant wrote (ProjectStage.assistant_notes). */
export interface StageAssistantNote {
  /** The block as appended, trimmed. */
  text: string;
  capability: AiActionCapability;
  /** The ai_actions row it came from; null when the note came from no logged action. */
  ai_action_id: UUID | null;
  added_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// items: everything a student saves
// ---------------------------------------------------------------------------------------

/** Later: "swatch", "voice", "sketch". */
export type ItemKind = "image" | "link" | "note";

/** "research": saved from a research result in the Assistant (a museum record, a paper, a craft source). */
export type ItemSource = "upload" | "camera" | "share_sheet" | "instagram" | "pinterest" | "web" | "research";

export interface Item {
  id: UUID;
  owner_id: UUID;
  kind: ItemKind;
  title: string | null;
  note: string | null;
  /**
   * What the picture shows, in the student's words: public pages read it out for the picture,
   * then its title, and a picture with neither stays decorative. Written where the title is
   * edited; never filled in from a page's tags. null for notes, links and undescribed pictures.
   */
  alt_text: string | null;
  /** for images: {owner_id}/{item_id}.{ext} in the private `items` bucket. Mock items have none. */
  storage_path: string | null;
  /**
   * The background-removed copy of a picture (a transparent PNG or WebP made in the portfolio
   * generator, "{owner_id}/{item_id}-cutout-{attempt}.{ext}"). The portfolio's surfaces (the
   * generator preview, the project PDF, the public pages) show it in place of the photo; the
   * Swatchbook and the Workbench keep the original. null = none (step 5).
   */
  cutout_path: string | null;
  /** for links, and the original source URL: the page a saved picture came from (the pin, the post) */
  url: string | null;
  source: ItemSource;
  /** e.g. "Fort Kochi", "Ajrakh board"; for a saved link, the credit: the pinner, "@handle" or the site */
  source_label: string | null;
  /**
   * A ready credit line, up to 300 characters, for an item saved from research ("Ismail
   * Mohammad Khatri, ajrakh, Victoria and Albert Museum"), built by code from the source's own
   * record, never by a model. null for everything else (step 3, docs/DATA_MODEL.md).
   */
  credit: string | null;
  /** The licence label of a research save, up to 120 characters ("CC0", "CC BY-SA 4.0"); else null. */
  licence: string | null;
  /**
   * The source's stable reference for a research save ("vam:O132500", "doi:10.1080/..."), so a
   * resource already saved shows as saved and can be checked again; else null.
   */
  source_ref: string | null;
  /**
   * 1–5 named colors for images, most used first (src/lib/palette.ts); empty for notes, links
   * without a picture, and pictures whose colors have not been read yet
   */
  palette: PaletteColor[];
  /** the palette names first, then the student's own tags ("Someday"); AI tags later */
  tags: string[];
  width: number;
  height: number;
  /** Cutting table position; null = not placed yet */
  canvas_x: number | null;
  canvas_y: number | null;
  /** degrees */
  canvas_rotation: number | null;
  created_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// project_items: projects reference items, never copy them
// ---------------------------------------------------------------------------------------

export interface ProjectItem {
  project_id: UUID;
  item_id: UUID;
  /**
   * null = the project's references strip; otherwise the stage it is shown in.
   * DATA_MODEL puts this nullable column in the primary key, which Postgres rejects; the
   * M6 migration needs a surrogate key plus UNIQUE NULLS NOT DISTINCT. The app shape stays.
   */
  stage: StageKey | null;
  /** order within the stage */
  position: number;
}

// ---------------------------------------------------------------------------------------
// tech_packs
// ---------------------------------------------------------------------------------------

export interface Measurement {
  /** point of measure letter, e.g. "A" */
  code: string;
  /** e.g. "Bust, 2.5 below armhole" */
  name: string;
  /**
   * size → cm, e.g. { XS: 83, S: 88, M: 93, L: 98 }. TechPack.sizes decides the columns;
   * values may be sparse (a size just added, a cell not filled in yet), so every read is
   * number | undefined.
   */
  values: Partial<Record<string, number>>;
  /** ± cm */
  tolerance: number;
}

export interface BomLine {
  item: string;
  details: string;
  /** free text with unit, e.g. "2.8 m" */
  qty: string;
}

/**
 * A label pinned to one flat: a measurement letter ("A") or a note ("Hand-rolled edge").
 * x and y are 0–1 of that flat's box, so they survive a new flat image, a narrow screen
 * and PDF export. (DATA_MODEL first had {x, y, label} in canvas pixels; changed at M0.)
 */
export interface FlatCallout {
  flat: "front" | "back";
  x: number;
  y: number;
  label: string;
}

export interface TechPackFlats {
  /**
   * Item ids of the flat images. null until the student uploads a flat; the builder then
   * shows an SVG garment flat. (DATA_MODEL shows these as always present.)
   */
  front: UUID | null;
  back: UUID | null;
  callouts: FlatCallout[];
}

export interface TechPack {
  id: UUID;
  project_id: UUID;
  /** e.g. "Look 3, the rain dress" */
  look_name: string;
  /** default ["XS", "S", "M", "L"] */
  sizes: string[];
  /** default "M" */
  sample_size: string;
  measurements: Measurement[];
  bom: BomLine[];
  flats: TechPackFlats;
  updated_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// generated_assets
// ---------------------------------------------------------------------------------------

export type AssetKind = "motion_ad" | "reel" | "pdf";

export type AssetStatus = "rendering" | "ready" | "failed";

export type CameraMove = "orbit" | "push_in" | "float" | "drift";

export type AdFormat = "reel" | "story" | "square";

/** The motion-ad controls (docs/SCREENS.md §9), so a saved ad can be re-rendered. */
export interface AssetSettings {
  camera?: CameraMove;
  /** 0–100, default 60 */
  depth_strength?: number;
  /** text on the ad */
  text?: string;
  /** seconds: 6, 10 or 15 */
  length_s?: number;
  format?: AdFormat;
  credit?: boolean;
}

export interface GeneratedAsset {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  kind: AssetKind;
  status: AssetStatus;
  storage_path: string | null;
  settings: AssetSettings;
  created_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// events: portfolio analytics, inserted only from a server route
// ---------------------------------------------------------------------------------------

/** asset_save is reserved until reels and ads appear on the portfolio: nothing records it yet. */
export type EventType = "view" | "pdf_download" | "contact_click" | "asset_save";

/**
 * Where a visit came from, from ?ref= or the referrer (src/lib/analytics/sources.ts):
 * "other" is any other site (Google included); "search" is reserved for Notch search, which
 * does not exist yet (accepted as ?ref=search, never generated).
 */
export type EventSource = "instagram" | "qr" | "linkedin" | "search" | "other" | "direct";

export type ViewerKind = "anonymous" | "student" | "brand";

/** For brand viewers, later. */
export interface ViewerMeta {
  role?: string;
  org_type?: string;
  city?: string;
}

/** Named AppEvent because Event is a DOM global. */
export interface AppEvent {
  /** bigint identity */
  id: number;
  /** whose portfolio */
  owner_id: UUID;
  project_id: UUID | null;
  type: EventType;
  /**
   * The landing view of a visit carries where it came from; later views of the same visit,
   * and clicks without a landing, carry null. "Where visitors came from" counts landings.
   */
  source: EventSource | null;
  viewer_kind: ViewerKind;
  viewer_meta: ViewerMeta | null;
  /** time on page, visible time only */
  duration_ms: number | null;
  /** Time per chapter on a project page view, stage key to ms (step 5); null otherwise. */
  stage_ms: Record<StageKey, number> | null;
  created_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// calendar_entries: small, for "Coming up"
// ---------------------------------------------------------------------------------------

export type CalendarEntryKind = "personal" | "industry";

export interface CalendarEntry {
  id: UUID;
  owner_id: UUID;
  /** null shows as "[date]" for industry dates that are not confirmed */
  date: DateString | null;
  title: string;
  kind: CalendarEntryKind;
}

// ---------------------------------------------------------------------------------------
// The toolkit tables (N2–N6): rows the engines define, plus owner_id where DATA_MODEL left
// ownership to the project (decided at step 3: every toolkit row names its owner).
// ---------------------------------------------------------------------------------------

/** A range_plans row: one plan per project (src/lib/range), with its owner. */
export interface RangePlanRow extends RangePlan {
  owner_id: UUID;
}

/** A fittings row (src/lib/fit), with its owner. */
export interface FittingRow extends Fitting {
  owner_id: UUID;
}

// ---------------------------------------------------------------------------------------
// ai_actions: the AI transparency log (docs/BRANCH_AI_PLAN.md §7.3)
// ---------------------------------------------------------------------------------------

/** The capabilities, plus "chore" for small jobs such as palette suggestions. */
export type AiActionCapability = CapabilityId | "chore";

export type AiActionStatus = "ok" | "failed";

/**
 * One row per Assistant action that reached a provider (src/lib/ai/run.ts, AiActionLog). Cache
 * hits write no row. The public sees only capability, stage, summary and date, and only for a
 * published project with show_ai_log on; never output or input_hash.
 */
export interface AiAction {
  id: UUID;
  owner_id: UUID;
  project_id: UUID | null;
  capability: AiActionCapability;
  /** The stage key it ran in. */
  stage: StageKey | null;
  /** One line, written by code: "Brief decoded", "Mock jury, 12 questions". */
  summary: string;
  /** sha256 of capability, prompt version, model, owner and input: the cache key (AI_CACHE_DAYS). */
  input_hash: string;
  /** The structured result (JSON); null for a failed action. */
  output: unknown;
  tokens_in: number;
  /**
   * Gemini's raw_prompt_token summed over the action's calls: the prompt the model actually
   * read (system instruction and schema included); null for providers that do not report it
   * (step 5).
   */
  tokens_in_raw: number | null;
  tokens_out: number;
  tokens_reasoning: number;
  provider: ProviderId | null;
  model: string | null;
  status: AiActionStatus;
  /** Whether it used one of the month's free actions (AI_MONTHLY_FREE_ACTIONS). */
  counted: boolean;
  prompt_version: number;
  latency_ms: number;
  /** When the student added the result to their work ("Add milestones", "Add to stage notes"); null until then. */
  applied_at: Timestamp | null;
  created_at: Timestamp;
}

// ---------------------------------------------------------------------------------------
// craft_sources, research_places, research_runs: the research agent's store
// ---------------------------------------------------------------------------------------

/** quote: the passage may be sent and quoted; link_only: the terms forbid storing it, so only the link. */
export type CraftSourceUse = "quote" | "link_only";

/** live: in use; held: kept out until a problem is sorted (D'source's injected spam); retired: gone. */
export type CraftSourceStatus = "live" | "held" | "retired";

/**
 * A curated craft source: a passage a person has checked against its page (GI registry,
 * museum record, encyclopedia, government report, article). Read by every student; written by
 * admins only. Seeded at step 3 from the research's curated list (the live rows).
 */
export interface CraftSourceRow {
  /** Stable text id from the list: "gi-15", "ajrakh-vam-O132500". */
  id: string;
  /** "Kanchipuram silk weaving" */
  craft: string;
  /** Other spellings: "Kanjivaram", "Kancheepuram silk". */
  aliases: string[];
  /** "Tamil Nadu" */
  region: string;
  title: string;
  /** https only. */
  url: string;
  publisher: string;
  kind: SourceKind;
  /** The checked words, up to 2,000 characters; null for link_only rows (never stored). */
  passage: string | null;
  /** "Application Details", "p. 42"; null for a web page with no section. */
  page: string | null;
  /** "CC BY-SA 4.0", "© Victoria and Albert Museum, London". */
  licence: string;
  /** What the source's terms allow, in a line. */
  terms_note: string | null;
  use: CraftSourceUse;
  status: CraftSourceStatus;
  /** Problems found on the source: "site_injected_spam_links". */
  flags: string[];
  /** Rows that disagree share a group and are sent together ("Sources differ"); never resolved by the model. */
  conflict_group: string | null;
  /** The curator's note: what disagrees, what to prefer. */
  notes: string | null;
  /** GI registry facts as the registry gives them ("certificate_date": "02-06-2005"); null for other sources. */
  gi_facts: Record<string, string> | null;
  /** When a person last checked the passage against the page. */
  checked_on: DateString;
  first_checked_on: DateString | null;
  /** Faculty review, later. */
  reviewed_by: string | null;
  reviewed_on: DateString | null;
}

/**
 * A place to go and see (a museum, library, design centre), Chennai first. Only verified facts:
 * every row cites the page it came from and the date it was checked.
 */
export interface ResearchPlace {
  /** Stable text id: "dakshinachitra". */
  id: string;
  name: string;
  city: string;
  /** Crafts it bears on, in craft_sources' names. */
  crafts: string[];
  /** Regions it bears on: "Tamil Nadu". */
  regions: string[];
  /** Topics: "textiles", "library", "handloom". */
  topics: string[];
  /** What is there, from the cited page. */
  what_is_there: string;
  /** How to get in (booking, days), only when a page says so; else null. */
  access_rules: string | null;
  contact_url: string | null;
  /** The page the facts come from. */
  source_url: string;
  checked_on: DateString;
}

/** Where a research run is: running, then how it ended (judge.md §5's done statuses, plus failed). */
export type ResearchRunStatus = "running" | "complete" | "partial" | "no_results" | "resources_only" | "stopped" | "failed";

/**
 * One research request and what it found (owner only). Written three times: at the start,
 * after the resources, and when done. Kept 28 days (the V&A's limit on stored API data), then
 * removed; the written answer stays only in ai_actions.output. The shapes of plan, resources,
 * passages, answer and sources_status belong to the research agent (src/lib/research); the
 * store keeps them as JSON.
 */
export interface ResearchRun {
  id: UUID;
  owner_id: UUID;
  project_id: UUID | null;
  stage: StageKey | null;
  /** The question as asked, up to 500 characters. */
  question: string;
  /** "all", "objects", "images", "read", "watch", "places". */
  scope: string;
  plan: unknown;
  /** The resource cards (R1..R24). */
  resources: unknown[];
  /** The passages the answer was written from. */
  passages: unknown[];
  answer: unknown;
  status: ResearchRunStatus;
  /** Per source: ok, empty, timeout, error, skipped_budget, off. */
  sources_status: unknown;
  /** The ai_actions row of the written answer, if one was written. */
  ai_action_id: UUID | null;
  counted: boolean;
  created_at: Timestamp;
  /** created_at + 28 days. */
  expires_at: Timestamp;
}
