import type { Tables } from "../store/tables";
import type { Profile, UUID } from "../types";
import { draftSize, loomLabel, matchPreset, normalizeDraft, presetById, type Draft, type WeaveDraft } from "../weave";
import type { StudioProjectRef } from "./studio";
import {
  chooseToolProject,
  getStudioSession,
  ownToolRows,
  toolContextLine,
  toolProjects,
  type ToolProjectOption,
} from "./toolkit-common";

// What the Weave Draft Studio reads (docs/SCREENS.md §18; docs/BRANCH_AI_PLAN.md §4.3;
// docs/mockups/WeaveStudio.dc.html): the project it works on, that project's saved drafts and
// the draft to open. Pure builders over the tables, tested on the seed, plus the async getter
// for the page. The draft itself is edited in the browser through the engine (src/lib/weave)
// and saved by the tool's actions (src/app/studio/tools/weave-studio/actions.ts).
//
// Which project opens: the one asked for (?project=), else the project of the draft asked for
// (?draft=), else the project of the student's most recent draft, else the first project whose
// stages offer the tool, else the lead project. Which draft opens: the one asked for when it is
// on that project, none for ?draft=new (a new draft from the library), else the project's most
// recent draft, else none.

export const WEAVE_STUDIO_PATH = "/studio/tools/weave-studio";

/** The address of the studio on a project, on one of its drafts or a new one. */
export function weaveStudioHref(projectId: UUID, draftId?: UUID | "new" | null): string {
  const query = new URLSearchParams({ project: projectId });
  if (draftId) query.set("draft", draftId);
  return `${WEAVE_STUDIO_PATH}?${query.toString()}`;
}

/** A saved draft in the "Saved drafts" list. */
export interface WeaveDraftSummary {
  id: UUID;
  name: string;
  href: string;
  /** Mono parts: "24 x 24", "4 shafts, 4 treadles". */
  meta: string[];
  /** The library weave it still is, "2/2 twill", or null once the student changed a cell. */
  weave: string | null;
}

/** The draft the studio opens, as the editor needs it. */
export interface OpenWeaveDraft extends Draft {
  id: UUID;
  name: string;
  updated_at: string;
}

export interface WeaveStudioView {
  /** The project the drafts belong to. */
  project: ToolProjectOption;
  /** Every active project, for the project switcher. */
  projects: StudioProjectRef[];
  /** "Kora cotton, woven  |  Stage 5, Repeats, colorways and weaves" (WeaveStudio.dc.html:29). */
  contextLine: string;
  /** The project's saved drafts, the most recent first. */
  drafts: WeaveDraftSummary[];
  /** The draft that opens, or null for a new one from the library. */
  draft: OpenWeaveDraft | null;
  /**
   * What the address asked for: the ?draft= value ("new", an id) or "". The editor starts
   * over from `draft` only when this changes, so a refresh after a save keeps newer edits.
   */
  openKey: string;
  /** The student's name, written as the WIF file's author. */
  author: string;
  /** The studio's address, for the project switcher. */
  basePath: string;
  /** "Start a new draft": the studio on this project with a new draft from the library. */
  newDraftHref: string;
}

/** One saved draft for the list. */
export function weaveDraftSummary(draft: WeaveDraft): WeaveDraftSummary {
  const clean = normalizeDraft(draft);
  const { ends, picks } = draftSize(clean);
  const preset = matchPreset(clean);
  return {
    id: draft.id,
    name: draft.name,
    href: weaveStudioHref(draft.project_id, draft.id),
    meta: [`${ends} x ${picks}`, loomLabel(clean.shafts, clean.treadles)],
    weave: preset ? (presetById(preset)?.name ?? null) : null,
  };
}

function openDraftOf(draft: WeaveDraft): OpenWeaveDraft {
  // A stored row read back through the engine, so the editor never meets a malformed one.
  const clean = normalizeDraft(draft);
  return {
    id: draft.id,
    name: draft.name,
    updated_at: draft.updated_at,
    shafts: clean.shafts,
    treadles: clean.treadles,
    threading: clean.threading,
    tieup: clean.tieup,
    treadling: clean.treadling,
    warp_colors: clean.warp_colors,
    weft_colors: clean.weft_colors,
    epi: clean.epi,
    ppi: clean.ppi,
  };
}

export interface WeaveStudioRequest {
  projectId?: string | null;
  /** A draft id, or "new". */
  draftId?: string | null;
}

/** The studio's view; null when the student has no active project to keep drafts on. */
export function weaveStudioView(t: Tables, owner: Profile, request: WeaveStudioRequest = {}): WeaveStudioView | null {
  const options = toolProjects(t, owner, "weave_studio");
  if (options.length === 0) return null;
  const all = ownToolRows(t, owner, "weave_drafts");
  const draftId = request.draftId ?? null;
  const asked = draftId && draftId !== "new" ? (all.find((draft) => draft.id === draftId) ?? null) : null;
  const optionOf = (id: UUID | null | undefined) => options.find((option) => option.id === id);
  const recent = request.projectId ? undefined : all.map((draft) => optionOf(draft.project_id)).find(Boolean);
  const project =
    optionOf(request.projectId) ??
    optionOf(asked?.project_id) ??
    recent ??
    chooseToolProject(options, request.projectId);
  if (!project) return null;

  const drafts = all.filter((draft) => draft.project_id === project.id);
  const open = draftId === "new" ? null : asked && asked.project_id === project.id ? asked : (drafts[0] ?? null);
  return {
    project,
    projects: options.map(({ id, title, color, palette, href }) => ({ id, title, color, palette, href })),
    contextLine: toolContextLine(project),
    drafts: drafts.map(weaveDraftSummary),
    draft: open ? openDraftOf(open) : null,
    openKey: draftId ?? "",
    author: owner.full_name,
    basePath: WEAVE_STUDIO_PATH,
    newDraftHref: weaveStudioHref(project.id, "new"),
  };
}

export async function getWeaveStudio(request: WeaveStudioRequest = {}): Promise<WeaveStudioView | null> {
  const { t, owner } = await getStudioSession();
  return weaveStudioView(t, owner, request);
}
