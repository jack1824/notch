import { techPackForLook } from "../fit/compare";
import { fitCountLabel, fitCounts, fitName, fitPhotos, fittingsForLook, nextFitNo, splitNotes } from "../fit/log";
import { PHOTO_VIEWS, type FitMeasured, type FitSpec, type Fitting, type PhotoView } from "../fit/types";
import { fileHref } from "../files";
import { lookTitle, MAX_LOOKS, sanitizeLooks } from "../range/looks";
import type { Tables } from "../store/tables";
import type { DateString, Hex, Profile, StageKey, UUID } from "../types";
import { altOf } from "./studio";
import { lookCountOf, getStudioSession } from "./toolkit-common";
import {
  ownProjectOrNull,
  projectToolLinks,
  toolPageProject,
  toolPictures,
  type ProjectToolLinks,
  type ToolPageProject,
  type ToolPicture,
} from "./range";

// The Fit Log's view (docs/SCREENS.md §25, docs/BRANCH_AI_PLAN.md §5.6, FitLog.dc.html): the
// looks pane with each look's number of fittings, each look's fittings in order with their
// photos by view, issues and changes as the numbered lines the notes pane shows, and the spec
// the fittings are checked against: the project's tech pack when it names the look ("Look 4,
// chore coat"; techPackForLook). The comparison itself is the engine's (src/lib/fit/compare.ts)
// and runs on the screen. Pure builders over the tables plus an async getter.

/** The stage fitting photos are saved to (the Fashion Design template's "Pattern, toile and fit"). */
export const FIT_STAGE: StageKey = "fit";

export interface FitPhotoView {
  id: UUID;
  /** The stored image, or null for an item without a file (the seed's). */
  src: string | null;
  color: Hex;
  /** What the photo shows, or null when the student has not said. */
  alt: string | null;
  label: string;
}

export interface FittingView {
  id: UUID;
  fitNo: number;
  /** "Fit 3" */
  name: string;
  fittedOn: DateString;
  /** "8 Sep 2026" */
  dateLabel: string;
  photos: Record<PhotoView, FitPhotoView | null>;
  /** One per line, as the notes pane numbers them (splitNotes). */
  issues: string[];
  changes: string[];
  nextSteps: string;
  /** What was measured on the toile, point code to cm, as saved. */
  measured: FitMeasured;
  /** The fields as stored, for the edit form. */
  /** The photo slots as stored: front, side, back; a slot without a photo is null. */
  form: { fitted_on: DateString; photo_item_ids: (UUID | null)[]; issues: string; changes: string; next_steps: string };
}

/** The tech pack a look's fittings are checked against. */
export interface FitSpecView extends FitSpec {
  lookName: string;
}

export interface FitLookView {
  lookNo: number;
  /** "Look 4, chore coat" (FitLog.dc.html:44), from the range plan; "Look 6" without one. */
  title: string;
  count: number;
  /** "3 fits" */
  countLabel: string;
  /** Fit 1 first. */
  fittings: FittingView[];
  nextFitNo: number;
  /** The spec for this look, or null when the project's tech pack names another look (or none). */
  spec: FitSpecView | null;
}

export interface FitLogView {
  project: ToolPageProject;
  /** Every look of the plan (or the planned count), then any other look with fittings. */
  looks: FitLookView[];
  /** The look the page opens on: the one asked for, else the one fitted last, else the first. */
  initialLook: number | null;
  /** The range plan's number of looks, or null without a plan (a fitting can then name any look). */
  planLooks: number | null;
  /** The project's tech pack, whichever look it names. */
  techPack: { lookName: string; lookNo: number | null } | null;
  /** Pictures for the photo picker: the fit stage's first. */
  pictures: ToolPicture[];
  links: ProjectToolLinks;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-09-08" → "8 Sep 2026", read as a calendar date (the same on every server and browser). */
export function fitDateLabel(date: DateString): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${Number(match[3])} ${month} ${match[1]}` : date;
}

function photoView(t: Tables, owner: Profile, id: UUID | null): FitPhotoView | null {
  if (!id) return null;
  const item = t.items.find((candidate) => candidate.id === id && candidate.owner_id === owner.id);
  if (!item) return null;
  return {
    id: item.id,
    src: fileHref(item.storage_path),
    color: item.palette[0]?.hex ?? "#E6E8E1",
    alt: altOf(item),
    label: item.title ?? "Fitting photo",
  };
}

export function fittingView(t: Tables, owner: Profile, fitting: Fitting): FittingView {
  const ids = fitPhotos(fitting);
  return {
    id: fitting.id,
    fitNo: fitting.fit_no,
    name: fitName(fitting.fit_no),
    fittedOn: fitting.fitted_on,
    dateLabel: fitDateLabel(fitting.fitted_on),
    photos: Object.fromEntries(PHOTO_VIEWS.map((view) => [view, photoView(t, owner, ids[view])])) as Record<
      PhotoView,
      FitPhotoView | null
    >,
    issues: splitNotes(fitting.issues),
    changes: splitNotes(fitting.changes),
    nextSteps: fitting.next_steps.trim(),
    measured: { ...fitting.measured },
    form: {
      fitted_on: fitting.fitted_on,
      photo_item_ids: [...fitting.photo_item_ids],
      issues: fitting.issues,
      changes: fitting.changes,
      next_steps: fitting.next_steps,
    },
  };
}

/** The look the page opens on: `asked` when it is listed, else the look fitted last, else the first. */
export function initialFitLook(looks: readonly FitLookView[], asked?: string | null): number | null {
  const askedNo = Number(asked);
  if (asked && looks.some((look) => look.lookNo === askedNo)) return askedNo;
  let latest: { lookNo: number; on: string } | null = null;
  for (const look of looks) {
    for (const fitting of look.fittings) {
      if (!latest || fitting.fittedOn > latest.on) latest = { lookNo: look.lookNo, on: fitting.fittedOn };
    }
  }
  return latest?.lookNo ?? looks[0]?.lookNo ?? null;
}

/** null when the project is not the student's. */
export function fitLogView(t: Tables, owner: Profile, projectId: string, askedLook?: string | null): FitLogView | null {
  const project = ownProjectOrNull(t, owner, projectId);
  if (!project) return null;
  const fittings = t.fittings.filter((fitting) => fitting.project_id === project.id && fitting.owner_id === owner.id);
  const plan = t.range_plans.find((candidate) => candidate.project_id === project.id && candidate.owner_id === owner.id);
  const planLooks = plan ? sanitizeLooks(plan.looks) : null;
  const pack = t.tech_packs.find((candidate) => candidate.project_id === project.id) ?? null;
  // The look the tech pack names, read by the engine's rule (techPackForLook).
  const packLook = pack ? (Array.from({ length: MAX_LOOKS }, (_, index) => index + 1).find((no) => techPackForLook([pack], no)) ?? null) : null;

  const looks: FitLookView[] = fitCounts(fittings, lookCountOf(t, project)).map(({ look_no, count }) => {
    const planLook = planLooks?.[look_no - 1];
    const own = techPackForLook(pack ? [pack] : [], look_no);
    return {
      lookNo: look_no,
      title: planLook ? lookTitle(planLook, look_no) : `Look ${look_no}`,
      count,
      countLabel: fitCountLabel(count),
      fittings: fittingsForLook(fittings, look_no).map((fitting) => fittingView(t, owner, fitting)),
      nextFitNo: nextFitNo(fittings, look_no),
      spec: own ? { lookName: own.look_name, measurements: own.measurements, sample_size: own.sample_size } : null,
    };
  });

  return {
    project: toolPageProject(t, project, "fit_log"),
    looks,
    initialLook: initialFitLook(looks, askedLook),
    planLooks: planLooks ? planLooks.length : null,
    techPack: pack ? { lookName: pack.look_name, lookNo: packLook } : null,
    pictures: toolPictures(t, owner, project.id, FIT_STAGE),
    links: projectToolLinks(project.id),
  };
}

export async function getFitLog(projectId: string, askedLook?: string | null): Promise<FitLogView | null> {
  const { t, owner } = await getStudioSession();
  return fitLogView(t, owner, projectId, askedLook);
}
