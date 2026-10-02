// App types, 1:1 with docs/DATA_MODEL.md. Keys stay snake_case, exactly as the Postgres
// columns, so mock data (src/lib/mock) and Supabase rows share one shape and the swap is a
// change of data source only. From M4, the generated src/lib/database.types.ts sits under
// these and they narrow its plain `string` and `Json` columns to the unions below.
//
// Where the data model leaves something open, the choice is noted inline.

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
  /** rich text as markdown */
  body: string | null;
  /** drives the Tape */
  completed_at: Timestamp | null;
  checklist: ChecklistItem[];
}

// ---------------------------------------------------------------------------------------
// items: everything a student saves
// ---------------------------------------------------------------------------------------

/** Later: "swatch", "voice", "sketch". */
export type ItemKind = "image" | "link" | "note";

export type ItemSource = "upload" | "camera" | "share_sheet" | "instagram" | "pinterest" | "web";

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
  /** for links, and the original source URL: the page a saved picture came from (the pin, the post) */
  url: string | null;
  source: ItemSource;
  /** e.g. "Fort Kochi", "Ajrakh board"; for a saved link, the credit: the pinner, "@handle" or the site */
  source_label: string | null;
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

export type EventType = "view" | "pdf_download" | "contact_click" | "asset_save";

/** From ?ref= or the referrer. */
export type EventSource = "instagram" | "qr" | "linkedin" | "search" | "direct";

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
  source: EventSource;
  viewer_kind: ViewerKind;
  viewer_meta: ViewerMeta | null;
  /** time on page */
  duration_ms: number | null;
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
