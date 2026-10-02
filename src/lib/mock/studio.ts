import type { Garment } from "@/components/ui/GarmentPlaceholder";
import type { CalendarEntry, EventSource, GeneratedAsset, Hex, UUID } from "../types";
import { ID, mockId } from "./ids";
import { SHOWCASE_ID } from "./showcase";

// Studio content from the mockups beyond the core rows: Coming up (Studio.dc.html:103-112),
// Made from this project, Materials and Collaborators (Workbench.dc.html:81-98), Someday and
// Opportunities (Studio.dc.html:89-100), and the Front Row analytics (FrontRow.dc.html,
// Studio.dc.html:60-72). The calendar entries and generated assets seed the local store's
// tables (src/lib/store/seed.ts); the rest is display-only until its table exists. Ids: 6xx
// calendar entries, 7xx generated assets.
//
// Front Row numbers are mock until events are recorded (M8). The mockups' "412 views | 38 by
// recruiters" and the per-project and per-source splits are kept, and the 30 day chart is
// the mockup's curve (FrontRow.dc.html:56-57) rescaled so its buckets add up to those totals.

export const calendarEntries: CalendarEntry[] = [
  {
    id: mockId(601),
    owner_id: ID.aditi,
    date: "2026-10-14",
    title: "Jury, graduation collection",
    kind: "personal",
  },
  {
    id: mockId(602),
    owner_id: ID.aditi,
    date: "2026-10-20",
    title: "Tech pack submission, look 3",
    kind: "personal",
  },
  // Industry dates without a confirmed date stay "[date]" (SCREENS.md §4).
  { id: mockId(603), owner_id: ID.aditi, date: null, title: "Lakmé Fashion Week", kind: "industry" },
  {
    id: mockId(604),
    owner_id: ID.aditi,
    date: null,
    title: "Sustainable design competition closes",
    kind: "industry",
  },
];

export const generatedAssets: GeneratedAsset[] = [
  {
    id: mockId(701),
    owner_id: ID.aditi,
    project_id: ID.project.monsoon,
    kind: "motion_ad",
    status: "ready",
    storage_path: null,
    settings: {
      camera: "orbit",
      depth_strength: 60,
      text: "Monsoon",
      length_s: 10,
      format: "reel",
      credit: true,
    },
    created_at: "2026-09-27T20:00:00+05:30",
  },
  {
    id: mockId(702),
    owner_id: ID.aditi,
    project_id: ID.project.monsoon,
    kind: "reel",
    status: "rendering",
    storage_path: null,
    settings: { length_s: 15, format: "reel", credit: true },
    created_at: "2026-09-29T21:30:00+05:30",
  },
];

/**
 * How the generated assets are named and drawn (Workbench.dc.html:84-85,
 * FrontRow.dc.html:93-94): the table has no title column, and until renders exist a tile
 * stands in for the video's first frame. M7 adds a title or derives it when it saves real
 * assets.
 */
export const ASSET_DISPLAY: Record<UUID, { workbench: string; frontRow: string; color: Hex }> = {
  [mockId(701)]: { workbench: "3D motion ad, look 3", frontRow: "3D ad, look 3", color: "#8E3328" },
  [mockId(702)]: { workbench: "Lookbook Reel", frontRow: "Lookbook Reel", color: "#6F7479" },
};

/**
 * The Workbench's line for a stage in progress, saying what is in and what is left
 * (Workbench.dc.html:114 for Monsoon's tech pack), where the stage guide (STAGE_GUIDE) would
 * ask for work that is already ticked. Keyed by stage id. Studio only: a stage's `body` is
 * its public chapter text, so this cannot live there. No column holds it yet; M6 decides
 * whether the student writes it or it is built from the checklist.
 */
export const STAGE_SUMMARY: Record<UUID, string> = {
  // Monsoon, 07 Application (its tech pack)
  [mockId(ID.stageBase.monsoon + 6)]:
    "Flats and measurements are in. Add the bill of materials and print placement, then this stage is complete.",
  // Kolam, 04 Motif development
  [mockId(ID.stageBase.kolam + 3)]:
    "The dot grids are traced and the yarns matched. Choose the one motif you will knit.",
};

/** Workbench side panels. Mock until the Material library and Collaborators exist. */
export const materials: Record<UUID, { color: Hex; label: string }[]> = {
  [ID.project.monsoon]: [
    { color: "#E6DCC8", label: "Khadi, 60s count. Supplier in Tiruppur" },
    { color: "#8E3328", label: "Madder dye bath, Bagru" },
  ],
};

export const collaborators: Record<UUID, { name: string; color: Hex; role: string }[]> = {
  [ID.project.monsoon]: [
    { name: "Vikram S.", color: "#3D4F6B", role: "photographer, fashion communication" },
  ],
};

/** Today's Someday and Opportunities lists (Studio.dc.html:90-99). Mock until those features exist. */
export const someday: string[] = [
  "Voice note, 0:42. A collection around Madras checks, but oversized",
  "Sketchbook page, scanned yesterday",
];

export const opportunities: string[] = [
  "Print design internship at a D2C label, Bengaluru",
  "Paid brief: 3 block prints for a kidswear brand",
];

/** The sketchbook scan shows the dress it draws (Swatchbook.dc.html:63), outline only. */
export const ITEM_SKETCH: Record<UUID, Garment> = {
  [ID.item.sketchbookScan]: "dress",
};

// ---------------------------------------------------------------------------------------
// Front Row
// ---------------------------------------------------------------------------------------

export type FrontRowPeriod = "7d" | "30d" | "season";

export interface MockViewSeries {
  /** Views per bucket, oldest first. */
  all: number[];
  /** Views by logged-in recruiters and brands, same buckets. */
  recruiters: number[];
  /** "Graduate show": the bucket it falls in, drawn as a dashed marker. */
  marker: { index: number; label: string } | null;
  /** The chart's accessible summary. */
  summary: string;
}

export const viewSeries: Record<FrontRowPeriod, MockViewSeries> = {
  "7d": {
    all: [14, 12, 16, 13, 18, 15, 17],
    recruiters: [1, 1, 2, 1, 2, 1, 2],
    marker: null,
    summary: "Views over 7 days, steady at 12 to 18 a day",
  },
  "30d": {
    all: [10, 13, 11, 16, 14, 19, 18, 26, 45, 41, 35, 37, 42, 40, 45],
    recruiters: [1, 1, 1, 2, 2, 2, 2, 2, 4, 4, 3, 3, 4, 3, 4],
    marker: { index: 8, label: "Graduate show" },
    summary: "Views over 30 days, rising after the graduate show",
  },
  season: {
    all: [38, 44, 41, 52, 58, 49, 63, 71, 66, 140, 128, 119],
    recruiters: [2, 3, 2, 4, 5, 3, 6, 7, 6, 14, 12, 11],
    marker: { index: 9, label: "Graduate show" },
    summary: "Views this season, highest after the graduate show",
  },
};

/** Views per published project in each period, by project id. */
export const projectViews: Record<FrontRowPeriod, Record<UUID, number>> = {
  "7d": {
    [ID.project.monsoon]: 71,
    [SHOWCASE_ID.project.chettinad]: 22,
    [SHOWCASE_ID.project.kora]: 12,
  },
  "30d": {
    [ID.project.monsoon]: 268,
    [SHOWCASE_ID.project.chettinad]: 84,
    [SHOWCASE_ID.project.kora]: 60,
  },
  season: {
    [ID.project.monsoon]: 512,
    [SHOWCASE_ID.project.chettinad]: 173,
    [SHOWCASE_ID.project.kora]: 116,
    [SHOWCASE_ID.project.leaf]: 68,
  },
};

/** Share of visits by source, in percent (FrontRow.dc.html:83-89). */
export const sourceShares: Record<FrontRowPeriod, Partial<Record<EventSource, number>>> = {
  "7d": { instagram: 52, qr: 6, linkedin: 17, search: 25 },
  "30d": { instagram: 44, qr: 18, linkedin: 15, search: 23 },
  season: { instagram: 41, qr: 24, linkedin: 14, search: 21 },
};

export interface MockViewer {
  role: string;
  kind: "Recruiter" | "Brand";
  detail: string;
}

export const whoLooked: MockViewer[] = [
  { role: "Design lead", kind: "Recruiter", detail: "D2C womenswear label, Bengaluru. Spent 4 min on Monsoon" },
  { role: "Merchandiser", kind: "Brand", detail: "Export house, Tiruppur. Downloaded your PDF" },
  { role: "Studio founder", kind: "Brand", detail: "Handloom studio, Jaipur. Viewed 3 projects" },
];

/** Saves and shares of generated assets (FrontRow.dc.html:93-94), by asset id. */
export const assetStats: Record<UUID, string> = {
  [mockId(701)]: "18 saves",
  [mockId(702)]: "9 shares",
};

/**
 * The insights (FrontRow.dc.html:34-45, Studio.dc.html:65-66). Mock: from M8 they come from
 * the rules in docs/DATA_MODEL.md over real events. The first is the lead one, shown in the
 * dark panel and on Today (in Today's own words).
 */
export const insights: { text: string; action?: string; hint?: string }[] = [
  {
    text: "Monsoon gets three times more attention than your other work. Put it first.",
    action: "Reorder portfolio",
  },
  {
    text: "Recruiters spend the longest on your tech pack pages.",
    hint: "Add tech packs to your other two projects.",
  },
  {
    text: "Your QR cards at the graduate show brought 61 visits.",
    hint: "Print cards for the Chennai exhibition too.",
  },
];

export const todayInsight = {
  text: "Your Monsoon collection gets three times more attention than your other work. Put it first.",
  action: "Move it to the top",
};

/** Two lines under the Today insight (Studio.dc.html:68-70). */
export const thisWeek: string[] = [
  "A design lead at a D2C label in Bengaluru viewed your portfolio",
  "Your 3D ad was saved 18 times on Instagram",
];
