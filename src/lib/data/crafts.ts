import {
  artisanCount,
  canPublish,
  checksSummary,
  craftChecks,
  craftContext,
  craftMeta,
  craftTitle,
  type CraftDoc,
} from "../crafts";
import { STUDIO_TIME_ZONE } from "../dates";
import { CRAFT_LIMITS } from "../store/edits-toolkit";
import type { Tables } from "../store/tables";
import { workbenchHref } from "../studio-nav";
import type { DateString, Hex, Profile, Project, StageKey, UUID } from "../types";
import {
  chooseToolProject,
  getStudioSession,
  ownToolRows,
  toolItems,
  toolProjects,
  toolStageOf,
  type ToolItemOption,
} from "./toolkit-common";

// What the Craft Cluster Documenter reads ("Craft studies" in the sidebar; docs/SCREENS.md
// §19; docs/BRANCH_AI_PLAN.md §4.5; docs/mockups/CraftDoc.dc.html): the list of the student's
// craft studies at /studio/crafts and one study at /studio/crafts/[id]. Pure builders over the
// tables, tested on the seed, plus the async getters for the pages. The header lines, the
// publish checks and the public view all come from the engine (src/lib/crafts), so a study
// reads the same in the list, on its page and in the public preview. Edits go through the
// tool's actions (src/app/studio/crafts/actions.ts).

export const CRAFTS_PATH = "/studio/crafts";

export function craftStudyHref(id: UUID): string {
  return `${CRAFTS_PATH}/${encodeURIComponent(id)}`;
}

const DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDIO_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in the Studio's time zone, "2026-10-03", for the visit date check. */
export function studioToday(now: Date = new Date()): DateString {
  return DAY.format(now);
}

/** The tile behind a picture while it loads, and for an item without a stored image. */
const EMPTY_TILE: Hex = "#E6E8E1";

/** A project a craft study can link to, for "Start a craft study". */
export interface CraftProjectOption {
  id: UUID;
  title: string;
  color: Hex;
  /** The stage that offers craft studies ("Research and craft study"), or null. */
  stageLabel: string | null;
}

/** A craft study in the list. */
export interface CraftRowView {
  id: UUID;
  href: string;
  /** "Dabu mud-resist printing, Bagru" */
  title: string;
  /**
   * Mono parts: "Rajasthan", "Visited [date]", "5 steps", "3 motifs". The artisans are counted
   * once, in the consent line.
   */
  meta: string[];
  project: { title: string; color: Hex };
  /** "Ready for your portfolio" or "4 things to fix". */
  summary: string;
  ready: boolean;
  /** "2 of 3 artisans have given consent", "No artisans yet". */
  consentLine: string;
  /** The first photo of a step or motif, or null. */
  photo: { src: string | null; color: Hex; alt: string | null } | null;
}

export interface CraftListView {
  rows: CraftRowView[];
  projects: CraftProjectOption[];
  /** The project "Start a craft study" offers first: the first whose stages offer the tool. */
  defaultProjectId: UUID | null;
}

function ownProjectOf(t: Tables, owner: Profile, projectId: UUID): Project | null {
  return t.projects.find((project) => project.id === projectId && project.owner_id === owner.id) ?? null;
}

/**
 * "2 of 3 artisans have given consent", "No artisans yet". Always names how many artisans
 * there are, as the list row counts them only here.
 */
export function consentLine(doc: Pick<CraftDoc, "artisans">): string {
  const total = doc.artisans.length;
  if (total === 0) return "No artisans yet";
  const given = doc.artisans.filter((artisan) => artisan.consent).length;
  if (given === total) return total === 1 ? "1 artisan, consent given" : `All ${total} artisans have given consent`;
  return `${given} of ${total} ${total === 1 ? "artisan has" : "artisans have"} given consent`;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The ids of every picture a study shows: its steps' photos, then its motifs'. */
export function craftPhotoIds(doc: Pick<CraftDoc, "steps" | "motifs">): UUID[] {
  const ids = [...doc.steps.flatMap((step) => step.photo_item_ids), ...doc.motifs.map((motif) => motif.item_id)];
  return [...new Set(ids.filter((id): id is UUID => typeof id === "string"))];
}

export function craftListView(t: Tables, owner: Profile, today: DateString): CraftListView {
  const options = toolProjects(t, owner, "craft_documenter");
  const pictures = new Map(toolItems(t, owner).map((item) => [item.id, item]));
  const rows = ownToolRows(t, owner, "craft_docs").map((doc): CraftRowView => {
    const checks = craftChecks(doc, { today });
    const project = ownProjectOf(t, owner, doc.project_id);
    const photo = craftPhotoIds(doc)
      .map((id) => pictures.get(id))
      .find(Boolean);
    return {
      id: doc.id,
      href: craftStudyHref(doc.id),
      title: craftTitle(doc),
      meta: [
        ...craftMeta(doc).filter((part) => part !== artisanCount(doc.artisans.length)),
        count(doc.steps.length, "step"),
        count(doc.motifs.length, "motif"),
      ],
      project: { title: project?.title ?? "No project", color: project?.color ?? EMPTY_TILE },
      summary: checksSummary(checks),
      ready: canPublish(checks),
      consentLine: consentLine(doc),
      photo: photo ? { src: photo.src, color: photo.color, alt: photo.alt } : null,
    };
  });
  return {
    rows,
    projects: options.map((option) => ({
      id: option.id,
      title: option.title,
      color: option.color,
      stageLabel: option.stage?.label ?? null,
    })),
    defaultProjectId: chooseToolProject(options)?.id ?? null,
  };
}

export async function getCraftList(): Promise<CraftListView> {
  const { t, owner } = await getStudioSession();
  return craftListView(t, owner, studioToday());
}

/** One craft study, as its page edits it. */
export interface CraftStudyView {
  doc: CraftDoc;
  project: {
    id: UUID;
    title: string;
    color: Hex;
    /** The project on the Workbench. */
    href: string;
    published: boolean;
    /** The public project page. */
    publicHref: string;
  } | null;
  /** "Craft study  |  Linked to Monsoon, Research and craft study stage" (CraftDoc.dc.html:31). */
  context: string;
  /** The stage new photos are added to (the project's research stage), or null. */
  uploadStage: StageKey | null;
  /**
   * The student's pictures, the study's project and stage first: the photo picker's choices,
   * and how the study's own photos are drawn (by id).
   */
  pictures: ToolItemOption[];
  today: DateString;
  /** What one study keeps (CRAFT_LIMITS): the fields stop there. */
  limits: typeof CRAFT_LIMITS;
}

/** null when the study is not the student's (or does not exist). */
export function craftStudyView(t: Tables, owner: Profile, id: string, today: DateString): CraftStudyView | null {
  const doc = t.craft_docs.find((candidate) => candidate.id === id && candidate.owner_id === owner.id);
  if (!doc) return null;
  const project = ownProjectOf(t, owner, doc.project_id);
  const stage = project ? toolStageOf(t, project, "craft_documenter") : null;
  return {
    doc: structuredClone(doc),
    project: project
      ? {
          id: project.id,
          title: project.title,
          color: project.color,
          href: workbenchHref(project.id),
          published: project.published_at !== null,
          publicHref: `/${owner.username}/${project.slug}`,
        }
      : null,
    context: craftContext(project?.title, stage?.label),
    uploadStage: stage?.key ?? null,
    pictures: toolItems(t, owner, { projectId: project?.id ?? null, stage: stage?.key ?? null }),
    today,
    limits: CRAFT_LIMITS,
  };
}

export async function getCraftStudy(id: string): Promise<CraftStudyView | null> {
  const { t, owner } = await getStudioSession();
  return craftStudyView(t, owner, id, studioToday());
}
