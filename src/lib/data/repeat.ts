import { layoutLabel } from "../repeat/layout";
import { formatTileSize } from "../repeat/size";
import type { Repeat } from "../repeat/types";
import type { Tables } from "../store/tables";
import type { PaletteColor, Profile, StageKey, UUID } from "../types";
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

// What the Repeat Maker shows (docs/SCREENS.md §15, RepeatMaker.dc.html): the project and the
// stage it works in, the project's saved repeats, the repeat to open, the pictures a motif
// can come from and the background colors to offer. Pure over the tables (tested on the
// seed), plus the async getter the page calls.
//
// Which repeat opens: ?repeat= when it is the student's (its own project then opens with it),
// a blank repeat with ?new=1, else the project's newest. The motifs are the student's
// pictures with a stored file, the project's (and its stage's) first; a saved repeat's motif
// is listed even without a file (the seed's pictures have none), so the tool can say why it
// draws a sample in its place.

/** The base cloths the mockup offers as backgrounds (RepeatMaker.dc.html:163). */
export const BASE_CLOTHS: readonly PaletteColor[] = [
  { name: "Raw khadi", hex: "#E6DCC8" },
  { name: "Ivory", hex: "#F4EFE3" },
  { name: "Indigo", hex: "#2E3A87" },
  { name: "Charcoal", hex: "#3B3F43" },
];

/** A saved repeat in the tool's list. */
export interface RepeatSummary {
  id: UUID;
  /** "Half-drop, 28 x 28 cm". */
  label: string;
  /** The motif's title or caption. */
  motifLabel: string;
  /** The exported tile, when saved. */
  outputSrc: string | null;
  createdAt: string;
}

export interface RepeatMakerView {
  project: ToolProjectOption;
  /** Every active project, for the switcher. */
  projects: ToolProjectOption[];
  /** "Monsoon, reworked in khadi  |  Stage 5, Repeats, colorways and weaves". */
  context: string;
  /** The stage uploads and saved tiles go to; null when no stage of the project offers the tool. */
  stage: StageKey | null;
  /** The project's repeats, newest first. */
  repeats: RepeatSummary[];
  /** The repeat to open, as stored; null for a new one. */
  repeat: Repeat | null;
  /** Pictures a motif can be: with a file, the project's first; plus the open repeat's motif. */
  motifs: ToolItemOption[];
  /** Background choices: the base cloths, then the project's palette. */
  backgrounds: PaletteColor[];
  /** Where "Make colorways" goes. */
  colorwaysHref: string;
}

export interface RepeatMakerQuery {
  projectId?: string | null;
  repeatId?: string | null;
  /** Open a blank repeat instead of the newest. */
  fresh?: boolean;
}

/** null when the student has no active project. */
export function repeatMakerView(t: Tables, owner: Profile, query: RepeatMakerQuery = {}): RepeatMakerView | null {
  const options = toolProjects(t, owner, "repeat_maker");
  const asked = query.repeatId ? (ownToolRows(t, owner, "repeats").find((row) => row.id === query.repeatId) ?? null) : null;
  // A repeat asked for opens on its own project, when that project is active.
  const project = chooseToolProject(
    options,
    asked && options.some((option) => option.id === asked.project_id) ? asked.project_id : query.projectId,
  );
  if (!project) return null;

  const rows = ownToolRows(t, owner, "repeats", project.id);
  const repeat = asked && asked.project_id === project.id ? asked : query.fresh ? null : (rows[0] ?? null);
  const stage = project.stage?.key ?? null;
  const pictures = toolItems(t, owner, { projectId: project.id, stage });
  const motifs = pictures.filter((item) => item.src !== null || item.id === repeat?.motif_item_id);
  const label = (itemId: UUID) => pictures.find((item) => item.id === itemId)?.label ?? "A picture";
  const src = (itemId: UUID | null) => (itemId ? (pictures.find((item) => item.id === itemId)?.src ?? null) : null);

  return {
    project,
    projects: options,
    context: toolContextLine(project),
    stage,
    repeats: rows.map((row) => ({
      id: row.id,
      label: repeatLabel(row),
      motifLabel: label(row.motif_item_id),
      outputSrc: src(row.output_item_id),
      createdAt: row.created_at,
    })),
    repeat,
    motifs,
    backgrounds: uniqueColors([...BASE_CLOTHS, ...project.palette]),
    colorwaysHref: `/studio/tools/colorways?project=${encodeURIComponent(project.id)}${repeat ? `&repeat=${encodeURIComponent(repeat.id)}` : ""}`,
  };
}

/** "Half-drop, 28 x 28 cm". */
export function repeatLabel(repeat: Pick<Repeat, "layout" | "tile_w_cm" | "tile_h_cm">): string {
  return `${layoutLabel(repeat.layout)}, ${formatTileSize(repeat.tile_w_cm, repeat.tile_h_cm)}`;
}

/** Each hex once, the first name kept. */
function uniqueColors(colors: readonly PaletteColor[]): PaletteColor[] {
  const seen = new Set<string>();
  return colors.filter((color) => {
    const hex = color.hex.toUpperCase();
    if (seen.has(hex)) return false;
    seen.add(hex);
    return true;
  });
}

export async function getRepeatMaker(query: RepeatMakerQuery = {}): Promise<RepeatMakerView | null> {
  const { t, owner } = await getStudioSession();
  return repeatMakerView(t, owner, query);
}
