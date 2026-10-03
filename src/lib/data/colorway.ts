import type { Colorway } from "../colorway/types";
import { fileHref } from "../files";
import { layoutLabel } from "../repeat/layout";
import { formatCm } from "../repeat/size";
import type { Repeat, RepeatLayout } from "../repeat/types";
import type { Tables } from "../store/tables";
import type { Hex, Item, PaletteColor, Profile, UUID } from "../types";
import {
  chooseToolProject,
  getStudioSession,
  ownToolRows,
  toolContextLine,
  toolItems,
  toolProjects,
  type ToolItemOption,
  type ToolProjectOption,
} from "./toolkit-common";

// What Colorway Studio reads (docs/SCREENS.md §16, docs/BRANCH_AI_PLAN.md §4.2, mockup
// docs/mockups/Colorways.dc.html): the project it works on, the prints it can recolor (the
// project's repeats first, then the student's pictures), the palettes the "Palette source"
// select offers (src/lib/colorway paletteSources takes these), and the colorways already
// saved to the project. Pure builders over the tables, tested on the seed, plus the async
// getter the page calls. The pixels are read in the browser: the engine's quantizer runs
// there on the picture itself.
//
// A print is an item or a repeat:
// - An item is one of the student's pictures. Without a stored file (the seed's pictures are
//   color tiles) the studio draws a stand-in motif in the picture's own palette, and says so.
// - A repeat recolors its exported file when it has one (output_item_id); otherwise its motif,
//   tiled in the repeat's layout over its background. The colorway row records the item it
//   recolored (source_item_id) and the repeat (repeat_id).

/** The tile a repeat without an exported file is drawn from. */
export interface PrintRepeatView {
  layout: RepeatLayout;
  offsetXPct: number;
  offsetYPct: number;
  tileWidthCm: number;
  tileHeightCm: number;
  background: Hex;
  /** Percent of the fitted motif (repeats.settings.scale). */
  scale: number;
  /** Degrees, clockwise. */
  rotation: number;
}

/** A print in the picker: a picture or a repeat. */
export interface PrintOption {
  /** "item:<id>" or "repeat:<id>": the ?print= value. */
  id: string;
  kind: "item" | "repeat";
  /** The picture it recolors: the colorway's source_item_id. */
  itemId: UUID;
  repeatId: UUID | null;
  /** "Ajrakh board", "Laterite wall after rain". */
  label: string;
  /** The line over the tool's title: "Ajrakh board, half-drop, 28 cm" (Colorways.dc.html:26). */
  caption: string;
  /** The stored picture (the repeat's exported file, else its motif); null draws the stand-in. */
  src: string | null;
  width: number;
  height: number;
  /** The tile color in the picker when there is no file. */
  color: Hex;
  /** The picture's named palette, most used first: the stand-in is drawn in it. */
  palette: PaletteColor[];
  alt: string | null;
  /** Linked to the project (a repeat always is). */
  inProject: boolean;
  /** How to tile the motif, for a repeat without an exported file; null otherwise. */
  repeat: PrintRepeatView | null;
}

/** A colorway saved to the project. */
export interface SavedColorwayView {
  id: UUID;
  /** The print it recolors (a PrintOption id). */
  printId: string;
  /** One target per source color, in the source colors' order (src/lib/colorway types.ts). */
  palette: PaletteColor[];
  /** The name the student gave it ("Laterite"), or null (or left out) for the name of its leading color. */
  name?: string | null;
  /** The exported recolor, when it was saved with one. */
  outputSrc: string | null;
  createdAt: string;
}

/** What paletteSources (src/lib/colorway) needs, minus the student's own picks. */
export interface PaletteInputs {
  projects: { id: UUID; title: string; palette: PaletteColor[] }[];
  items: Pick<Item, "id" | "kind" | "title" | "source_label" | "palette">[];
}

export interface ColorwayStudioView {
  /** The student's name, for the colorway sheet. */
  studentName: string;
  /** Every active project, for the project switcher. */
  projects: ToolProjectOption[];
  project: ToolProjectOption;
  /** "Monsoon, reworked in khadi  |  Stage 5, Repeats, colorways and weaves". */
  contextLine: string;
  prints: PrintOption[];
  /** The print the studio opens on; null when there is nothing to recolor. */
  printId: string | null;
  palettes: PaletteInputs;
  /** The project's colorways, newest first. */
  saved: SavedColorwayView[];
  /** The Repeat Maker on this project. */
  repeatMakerHref: string;
}

export const REPEAT_MAKER_PATH = "/studio/tools/repeat-maker";
export const COLORWAYS_PATH = "/studio/tools/colorways";

export function itemPrintId(itemId: UUID): string {
  return `item:${itemId}`;
}

export function repeatPrintId(repeatId: UUID): string {
  return `repeat:${repeatId}`;
}

/** "Ajrakh board, half-drop, 28 cm" (Colorways.dc.html:26: "Bagru flower, half-drop, 32 cm"). */
export function repeatCaption(label: string, repeat: Pick<Repeat, "layout" | "tile_w_cm">): string {
  return `${label}, ${layoutLabel(repeat.layout).toLowerCase()}, ${formatCm(repeat.tile_w_cm)} cm`;
}

/**
 * A print's name: the picture's title, else where it came from ("Ajrakh board"), else its
 * source caption ("Camera, Fort Kochi").
 */
function printLabel(option: ToolItemOption, item: Pick<Item, "title" | "source_label"> | undefined): string {
  return item?.title?.trim() || item?.source_label?.trim() || option.label;
}

/** A picture as a print: drawable when it has a file or at least one color. */
function itemPrint(option: ToolItemOption, item?: Pick<Item, "title" | "source_label">): PrintOption | null {
  if (option.kind !== "image" || (!option.src && option.palette.length === 0)) return null;
  const label = printLabel(option, item);
  return {
    id: itemPrintId(option.id),
    kind: "item",
    itemId: option.id,
    repeatId: null,
    label,
    caption: label,
    src: option.src,
    width: option.width,
    height: option.height,
    color: option.color,
    palette: option.palette,
    alt: option.alt,
    inProject: option.inProject,
    repeat: null,
  };
}

/** A repeat as a print: its exported file when it has one, else its motif tiled. */
function repeatPrint(repeat: Repeat, byId: ReadonlyMap<UUID, ToolItemOption>, rows: ReadonlyMap<UUID, Item>): PrintOption | null {
  const output = repeat.output_item_id ? byId.get(repeat.output_item_id) : undefined;
  const motif = byId.get(repeat.motif_item_id);
  if (output?.src) {
    const label = motif ? printLabel(motif, rows.get(motif.id)) : printLabel(output, rows.get(output.id));
    return {
      ...itemPrint(output, rows.get(output.id))!,
      id: repeatPrintId(repeat.id),
      kind: "repeat",
      repeatId: repeat.id,
      label,
      caption: repeatCaption(label, repeat),
      inProject: true,
      repeat: null,
    };
  }
  if (!motif) return null;
  const base = itemPrint(motif, rows.get(motif.id));
  if (!base) return null;
  return {
    ...base,
    id: repeatPrintId(repeat.id),
    kind: "repeat",
    repeatId: repeat.id,
    caption: repeatCaption(base.label, repeat),
    inProject: true,
    repeat: {
      layout: repeat.layout,
      offsetXPct: repeat.offset_x_pct,
      offsetYPct: repeat.offset_y_pct,
      tileWidthCm: repeat.tile_w_cm,
      tileHeightCm: repeat.tile_h_cm,
      background: repeat.settings.background,
      scale: repeat.settings.scale,
      rotation: repeat.settings.rotation,
    },
  };
}

/** The print a saved colorway reopens on: its repeat while the repeat still draws that picture, else the picture. */
export function savedPrintId(colorway: Pick<Colorway, "repeat_id" | "source_item_id">, prints: readonly PrintOption[]): string {
  if (colorway.repeat_id) {
    const repeat = prints.find((print) => print.repeatId === colorway.repeat_id);
    if (repeat && repeat.itemId === colorway.source_item_id) return repeat.id;
  }
  return itemPrintId(colorway.source_item_id);
}

/**
 * The prints the studio offers on a project: its repeats (newest first), then the student's
 * pictures (the project's stage first, then the project, then the Swatchbook, newest first).
 */
export function colorwayPrints(t: Tables, owner: Profile, project: ToolProjectOption): PrintOption[] {
  const items = toolItems(t, owner, {
    projectId: project.id,
    stage: project.stage?.key ?? null,
    kinds: ["image"],
  });
  const byId = new Map(items.map((item) => [item.id, item]));
  const rows = new Map(t.items.filter((item) => byId.has(item.id)).map((item) => [item.id, item]));
  const repeats = ownToolRows(t, owner, "repeats", project.id)
    .map((repeat) => repeatPrint(repeat, byId, rows))
    .filter((print): print is PrintOption => print !== null);
  const pictures = items
    .map((item) => itemPrint(item, rows.get(item.id)))
    .filter((print): print is PrintOption => print !== null);
  return [...repeats, ...pictures];
}

/**
 * The print the studio opens on: the one asked for, else the print of the project's newest
 * saved colorway, else its newest repeat, else the first picture with a file (the project's
 * first), else the first print. null when there are none.
 */
export function choosePrint(
  prints: readonly PrintOption[],
  saved: readonly SavedColorwayView[],
  printId?: string | null,
): PrintOption | null {
  return (
    prints.find((print) => print.id === printId) ??
    prints.find((print) => print.id === saved[0]?.printId) ??
    prints.find((print) => print.kind === "repeat") ??
    prints.find((print) => print.src !== null) ??
    prints[0] ??
    null
  );
}

/** The palettes the "Palette source" select is built from: every project palette and every picture's. */
export function paletteInputs(t: Tables, owner: Profile): PaletteInputs {
  const projects = t.projects
    .filter((project) => project.owner_id === owner.id && project.palette.length > 0)
    .sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active") || a.sort_order - b.sort_order)
    .map((project) => ({
      id: project.id,
      title: project.title,
      palette: project.palette,
    }));
  const items = toolItems(t, owner)
    .filter((item) => item.kind === "image" && item.palette.length > 0)
    .map((item) => {
      const row = t.items.find((candidate) => candidate.id === item.id)!;
      return {
        id: row.id,
        kind: row.kind,
        title: row.title,
        source_label: row.source_label,
        palette: row.palette,
      };
    });
  return { projects, items };
}

/** The project's colorways, newest first, each with the print it reopens on. */
export function savedColorways(t: Tables, owner: Profile, projectId: UUID, prints: readonly PrintOption[]): SavedColorwayView[] {
  return ownToolRows(t, owner, "colorways", projectId).map((colorway) => {
    const output = colorway.output_item_id ? t.items.find((item) => item.id === colorway.output_item_id) : undefined;
    return {
      id: colorway.id,
      printId: savedPrintId(colorway, prints),
      palette: colorway.palette,
      name: colorway.name ?? null,
      outputSrc: fileHref(output?.storage_path),
      createdAt: colorway.created_at,
    };
  });
}

export interface ColorwayStudioQuery {
  projectId?: string | null;
  printId?: string | null;
}

/** Colorway Studio on a project (?project=, else the first whose stages offer it). null without an active project. */
export function colorwayStudioView(t: Tables, owner: Profile, query: ColorwayStudioQuery = {}): ColorwayStudioView | null {
  const projects = toolProjects(t, owner, "colorway_studio");
  const project = chooseToolProject(projects, query.projectId);
  if (!project) return null;
  const prints = colorwayPrints(t, owner, project);
  const saved = savedColorways(t, owner, project.id, prints);
  const print = choosePrint(prints, saved, query.printId);
  return {
    studentName: owner.full_name,
    projects,
    project,
    contextLine: toolContextLine(project),
    prints,
    printId: print?.id ?? null,
    palettes: paletteInputs(t, owner),
    saved,
    repeatMakerHref: `${REPEAT_MAKER_PATH}?project=${encodeURIComponent(project.id)}`,
  };
}

export async function getColorwayStudio(query: ColorwayStudioQuery = {}): Promise<ColorwayStudioView | null> {
  const { t, owner } = await getStudioSession();
  return colorwayStudioView(t, owner, query);
}
