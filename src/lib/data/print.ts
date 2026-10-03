import { templateFor } from "../disciplines";
import { normalizeFileType } from "../preflight/fabric";
import { isPlaceholderPartner } from "../print/partners";
import { isPresetId, type PresetId } from "../print/presets";
import type { PartnerType, PrintPartner } from "../print/types";
import { DEFAULT_FABRIC_WIDTH_CM } from "../repeat/fit";
import type { Repeat, RepeatLayout } from "../repeat/types";
import type { Tables } from "../store/tables";
import type { PaletteColor, Profile, UUID } from "../types";
import { repeatLabel } from "./repeat";
import {
  chooseToolProject,
  getStudioSession,
  ownToolRows,
  printPartnerOptions,
  toolContextLine,
  toolItems,
  toolProjects,
  type ToolItemOption,
  type ToolProjectOption,
} from "./toolkit-common";

// What Print Studio shows (docs/SCREENS.md §26, PrintStudio.dc.html): the files the student
// can print (their pictures with a stored file, the project's first), which of them are a
// Repeat Maker tile (so the fabric check knows the tile's real size and layout), the file and
// preset to open on, the print partners for the handoff, what a board prints beside the
// picture (the project's name and palette), and, for a colorway's saved recolor, its colors
// (the colorway sheet lists them with their names and hex). Pure over the tables (tested on the seed), plus
// the async getter the page calls.
//
// Opening: ?item= when it is one of the student's files; else ?repeat='s saved tile; else the
// project's newest saved repeat tile; else nothing yet (the tool asks for a file). The preset
// is ?preset= when valid, else the fabric sample for a repeat tile or a textile student, else
// the A3 jury board. The partners are the active ones in the student's city, else the
// bracketed placeholders (src/lib/print/partners.ts): never invented businesses, and never
// headed with a city that is not the student's own; a note says so when none are listed.

/** A Repeat Maker tile, with what the fabric check and the handoff need from its repeat. */
export interface PrintRepeatRef {
  id: UUID;
  /** "Half-drop, 28 x 28 cm". */
  label: string;
  layout: RepeatLayout;
  offsetXPct: number;
  offsetYPct: number;
  tileWidthCm: number;
  tileHeightCm: number;
  dpi: number;
  fabricWidthCm: number;
}

export interface PrintFileOption extends ToolItemOption {
  /** The repeat this picture is the saved tile of, else null. */
  repeat: PrintRepeatRef | null;
  /** The colors of the colorway this picture is the saved recolor of, else null (a colorway sheet lists them). */
  colorwayPalette: PaletteColor[] | null;
  /** The stored file's type, from its name ("png", "jpeg", "webp"). */
  fileType: string;
}

export interface PrintStudioView {
  /** The project the exports belong to; null when the student has no active project. */
  project: ToolProjectOption | null;
  projects: ToolProjectOption[];
  /** "Monsoon, reworked in khadi  |  Stage 8, Final collection", or null. */
  context: string | null;
  files: PrintFileOption[];
  initial: { preset: PresetId; itemId: UUID | null };
  partners: Record<PartnerType, PrintPartner[]>;
  /** The partners' city when they share one ("Print partners in Chennai"), else null. */
  partnerCity: string | null;
  /** Said under the partners when none are listed for the student ("Notch has no print partners listed in Pune yet..."), else null. */
  partnerNote: { text: string; askCity: boolean } | null;
  /** For the prefilled message: "Name: Aditi Rao." */
  studentName: string;
  /** What a board prints beside the picture. */
  board: { title: string; label: string; palette: PaletteColor[]; caption: string };
  /** The project's whole documents Print Studio can print: its PDF always, its tech pack's once it has one. */
  documents?: { techPack: boolean };
}

export interface PrintStudioQuery {
  projectId?: string | null;
  itemId?: string | null;
  repeatId?: string | null;
  preset?: string | null;
}

function repeatRef(repeat: Repeat): PrintRepeatRef {
  return {
    id: repeat.id,
    label: repeatLabel(repeat),
    layout: repeat.layout,
    offsetXPct: repeat.offset_x_pct,
    offsetYPct: repeat.offset_y_pct,
    tileWidthCm: repeat.tile_w_cm,
    tileHeightCm: repeat.tile_h_cm,
    dpi: repeat.dpi,
    fabricWidthCm: repeat.settings.fabric_width_cm ?? DEFAULT_FABRIC_WIDTH_CM,
  };
}

/** "png" from "{owner}/{id}.png"; "jpeg" for .jpg. */
function fileTypeOf(t: Tables, itemId: UUID): string {
  const path = t.items.find((item) => item.id === itemId)?.storage_path ?? "";
  const extension = path.slice(path.lastIndexOf(".") + 1);
  return normalizeFileType(extension || "png");
}

export function printStudioView(t: Tables, owner: Profile, query: PrintStudioQuery = {}): PrintStudioView {
  const repeats = ownToolRows(t, owner, "repeats");
  const askedRepeat = query.repeatId ? (repeats.find((row) => row.id === query.repeatId) ?? null) : null;
  const options = toolProjects(t, owner, "print_studio");
  const project = chooseToolProject(options, query.projectId ?? askedRepeat?.project_id ?? null);
  const tiles = new Map<UUID, Repeat>();
  // Newest first, so a tile saved by two repeats names the newer one.
  for (const repeat of repeats)
    if (repeat.output_item_id && !tiles.has(repeat.output_item_id)) tiles.set(repeat.output_item_id, repeat);

  const recolors = new Map<UUID, PaletteColor[]>();
  for (const colorway of ownToolRows(t, owner, "colorways"))
    if (colorway.output_item_id && !recolors.has(colorway.output_item_id)) recolors.set(colorway.output_item_id, colorway.palette);

  const files: PrintFileOption[] = toolItems(t, owner, { projectId: project?.id ?? null, stage: project?.stage?.key ?? null })
    .filter((item) => item.src !== null)
    .map((item) => {
      const repeat = tiles.get(item.id);
      return {
        ...item,
        repeat: repeat ? repeatRef(repeat) : null,
        colorwayPalette: recolors.get(item.id) ?? null,
        fileType: fileTypeOf(t, item.id),
      };
    });
  const known = (id: string | null | undefined) => (id && files.some((file) => file.id === id) ? id : null);
  const newestTile = project ? repeats.find((row) => row.project_id === project.id && known(row.output_item_id)) : undefined;
  const itemId = known(query.itemId) ?? known(askedRepeat?.output_item_id) ?? known(newestTile?.output_item_id) ?? null;
  const chosen = files.find((file) => file.id === itemId) ?? null;

  const preset: PresetId =
    query.preset && isPresetId(query.preset)
      ? query.preset
      : chosen?.repeat || owner.discipline === "textile_design"
        ? "fabric_sample"
        : "a3_jury_board";

  const partners = {
    textile: printPartnerOptions(t, "textile", owner.city || undefined),
    paper: printPartnerOptions(t, "paper", owner.city || undefined),
  };
  const real = [...partners.textile, ...partners.paper].filter((partner) => !isPlaceholderPartner(partner));
  const cities = new Set(real.map((partner) => partner.city.trim()).filter(Boolean));
  const city = (owner.city || "").trim();
  const partnerNote =
    real.length > 0
      ? null
      : city
        ? { text: `Notch has no print partners listed in ${city} yet. Name a printer you know in the message.`, askCity: false }
        : {
            text: "Notch has no print partners listed for you yet. Name a printer you know in the message.",
            askCity: true,
          };

  const projectRow = project ? t.projects.find((row) => row.id === project.id) : undefined;
  const moodLabel = projectRow ? templateFor(projectRow.discipline).find((stage) => stage.showsPalette)?.label : undefined;
  const title = project?.title ?? "";

  return {
    project,
    projects: options,
    context: project ? toolContextLine(project) : null,
    files,
    initial: { preset, itemId },
    partners,
    partnerCity: cities.size === 1 ? [...cities][0] : null,
    partnerNote,
    studentName: owner.full_name,
    board: {
      title,
      label: moodLabel ?? "Palette",
      palette: (project?.palette ?? []).slice(0, 4),
      caption: [owner.full_name, title].filter(Boolean).join("  |  "),
    },
    documents: { techPack: project ? t.tech_packs.some((pack) => pack.project_id === project.id) : false },
  };
}

export async function getPrintStudio(query: PrintStudioQuery = {}): Promise<PrintStudioView> {
  const { t, owner } = await getStudioSession();
  return printStudioView(t, owner, query);
}
