import type { Item } from "../types";
import { COLORS } from "./colors";
import { ID } from "./ids";
import { SHOWCASE_ID } from "./showcase";

// Aditi's Swatchbook. Items 401–407 are the cutting-table cards in
// docs/mockups/Swatchbook.dc.html: positions, rotations and colors copied exactly, sizes at
// 6x the mockup card (notes render at a fixed 190px width). The mockup's "Palette,
// auto-extracted" card is a view of palettes, not an item. 408 and 409 are the extra "Just
// saved" tiles in Studio.dc.html. 410–412 give Kolam and Indigo workwear their own
// references, and 413 is Monsoon's final garment photo (the portfolio hero): look 3, the
// madder-red rain dress of the tech pack and the motion ad (FrontRow.dc.html:93).
//
// Captions: source + source_label reproduce every Swatchbook caption with one rule per
// source: pinterest "Pinterest, {label}", camera "Camera, {label}", web "Website, {label}",
// share_sheet "{label}, share sheet", upload "{label}". Studio.dc.html captions the same
// colors differently in three places; the Swatchbook mockup is the source of truth.
//
// Mock items have no storage_path: screens draw palette[0] (or GarmentPlaceholder) instead
// of an image, so palette[0] is always the color of the tile in the mockups. Tags are the
// palette names (DATA_MODEL) followed by the mockups' own tags. alt_text is null except for
// the sketch scan, the one untitled picture the public Monsoon page shows that says something.

const C = COLORS;

function image({
  extraTags = [],
  ...fields
}: Omit<Item, "kind" | "owner_id" | "note" | "alt_text" | "storage_path" | "cutout_path" | "url" | "tags" | "credit" | "licence" | "source_ref"> &
  Partial<Pick<Item, "note" | "alt_text" | "url" | "owner_id">> & { extraTags?: string[] }): Item {
  return {
    kind: "image",
    owner_id: ID.aditi,
    note: null,
    alt_text: null,
    storage_path: null,
    cutout_path: null,
    url: null,
    credit: null,
    licence: null,
    source_ref: null,
    tags: [...fields.palette.map((color) => color.name), ...extraTags],
    ...fields,
  };
}

export const items: Item[] = [
  image({
    id: ID.item.ajrakh,
    title: null,
    source: "pinterest",
    source_label: "Ajrakh board",
    palette: [C.madderRed, C.indigo, C.charcoal, C.rawKhadi],
    extraTags: ["Hand-block print"],
    width: 1080,
    height: 1320,
    canvas_x: 40,
    canvas_y: 36,
    canvas_rotation: -2,
    created_at: "2026-09-26T19:05:00+05:30",
  }),
  image({
    id: ID.item.lateriteWall,
    title: "Laterite wall after rain",
    source: "camera",
    source_label: "Fort Kochi",
    palette: [C.laterite, C.rust, C.wetStone, C.sand],
    extraTags: ["Texture", "Weathered", "Earth tones", "Architecture", "Rain"],
    width: 900,
    height: 900,
    canvas_x: 250,
    canvas_y: 60,
    canvas_rotation: 0,
    created_at: "2026-09-29T08:40:00+05:30",
  }),
  image({
    id: ID.item.monsoonSky,
    title: null,
    source: "web",
    source_label: "monsoon sky",
    palette: [C.monsoonGrey, C.charcoal, C.unbleached, C.fadedDenim],
    extraTags: ["Rain"],
    width: 1200,
    height: 840,
    canvas_x: 430,
    canvas_y: 30,
    canvas_rotation: 1.5,
    created_at: "2026-09-29T18:20:00+05:30",
  }),
  image({
    id: ID.item.sketchbookScan,
    title: null,
    // On Monsoon's public mood board and Application chapter: the one seed picture described.
    alt_text: "Pencil sketch of look 3, an A-line khadi dress",
    source: "upload",
    source_label: "Sketchbook scan",
    palette: [C.rawKhadi, C.charcoal, C.sand, C.madderRed],
    extraTags: ["A-line", "Khadi"],
    width: 1020,
    height: 1200,
    canvas_x: 250,
    canvas_y: 270,
    canvas_rotation: 2,
    created_at: "2026-09-28T21:10:00+05:30",
  }),
  image({
    id: ID.item.instagramShare,
    title: null,
    source: "share_sheet",
    source_label: "Instagram",
    palette: [C.charcoal, C.monsoonGrey, C.rust, C.rawKhadi],
    extraTags: ["1970s"],
    width: 1020,
    height: 780,
    canvas_x: 40,
    canvas_y: 310,
    canvas_rotation: -1,
    created_at: "2026-09-25T13:30:00+05:30",
  }),
  image({
    id: ID.item.koraSwatch,
    title: null,
    source: "upload",
    source_label: "Material library, kora",
    palette: [C.kora, C.unbleached, C.laterite, C.wetStone],
    width: 1140,
    height: 1440,
    canvas_x: 460,
    canvas_y: 230,
    canvas_rotation: -2.5,
    created_at: "2026-09-24T11:00:00+05:30",
  }),
  {
    id: ID.item.bagruNote,
    owner_id: ID.aditi,
    kind: "note",
    title: null,
    note: "Printers in Bagru say madder fades on khadi after 3 washes. Test first.",
    alt_text: null,
    storage_path: null,
    cutout_path: null,
    url: null,
    // A note typed on the cutting table. DATA_MODEL has no "manual" source yet; "upload"
    // is the closest value.
    source: "upload",
    source_label: null,
    credit: null,
    licence: null,
    source_ref: null,
    palette: [],
    tags: [],
    width: 380,
    height: 260,
    canvas_x: 60,
    canvas_y: 520,
    canvas_rotation: -1,
    created_at: "2026-09-21T20:45:00+05:30",
  },
  image({
    id: ID.item.denimShare,
    title: null,
    source: "share_sheet",
    source_label: "Instagram",
    palette: [C.denim, C.fadedDenim, C.unbleached, C.rustThread],
    width: 1080,
    height: 1350,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-29T07:55:00+05:30",
  }),
  image({
    id: ID.item.mossBoard,
    title: null,
    source: "pinterest",
    source_label: null,
    palette: [C.moss, C.charcoal, C.sand, C.rust],
    width: 1080,
    height: 1440,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-26T10:15:00+05:30",
  }),
  image({
    id: ID.item.kolamThreshold,
    title: null,
    source: "camera",
    source_label: null,
    palette: [C.riceWhite, C.kumkum, C.turmeric, C.templeOchre],
    width: 1080,
    height: 1080,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-18T07:10:00+05:30",
  }),
  image({
    id: ID.item.turmericYarn,
    title: null,
    source: "camera",
    source_label: null,
    palette: [C.turmeric, C.templeOchre, C.riceWhite, C.kumkum],
    width: 1080,
    height: 1350,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-17T16:40:00+05:30",
  }),
  image({
    id: ID.item.workwearBoard,
    // Kabir's, the Fashion Design student: his Indigo workwear's board (showcase.ts).
    owner_id: SHOWCASE_ID.kabir,
    title: null,
    source: "pinterest",
    source_label: null,
    palette: [C.indigo, C.fadedDenim, C.unbleached, C.rustThread],
    width: 1080,
    height: 1440,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-15T12:00:00+05:30",
  }),
  image({
    id: ID.item.monsoonFinal,
    title: "Look 3, the rain dress",
    source: "upload",
    source_label: null,
    palette: [C.madderRed, C.rawKhadi, C.laterite, C.monsoonGrey],
    extraTags: ["Khadi", "Hand-block print"],
    width: 1600,
    height: 2000,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-09-10T17:30:00+05:30",
  }),
];
