import { fileHref } from "../files";
import { sampleColorClusters, sortSamples } from "../samples/library";
import type { Sample } from "../samples/types";
import type { Tables } from "../store/tables";
import type { ColorCluster } from "../swatchbook";
import type { Hex, Item, Profile, StageKey, UUID } from "../types";
import { altOf } from "./studio";
import { getStudioSession, toolItems, toolStageOf, type ToolItemOption } from "./toolkit-common";

// What the Sample Log reads (docs/SCREENS.md §17, docs/BRANCH_AI_PLAN.md §4.4, mockup
// docs/mockups/SampleLog.dc.html): the student's samples, newest first, the photos they show,
// the projects and stages a sample can be linked to, the pictures the form can attach, and the
// color filter's dots. The filters, titles, meta lines and spec rows come from the engine
// (src/lib/samples) in the screen, so a sample saved a moment ago reads the same as the rest.
// Pure builders over the tables, tested on the seed, plus the async getter the page calls.

/** A photo as a card or the detail pane shows it. */
export interface SamplePhotoView {
  id: UUID;
  /** The stored picture, or null for a picture without a file (the seed's are color tiles). */
  src: string | null;
  color: Hex;
  title: string | null;
  /** The student's description, else its title; null when it has neither. */
  alt: string | null;
  width: number;
  height: number;
}

/** A stage a sample can belong to. */
export interface SampleStageOption {
  key: StageKey;
  label: string;
}

/** A project a sample can be linked to, with its stages in order. */
export interface SampleProjectOption {
  id: UUID;
  title: string;
  color: Hex;
  active: boolean;
  stages: SampleStageOption[];
  /** The stage that offers the Sample Log (the textile "Sampling" stage), for a new sample. */
  sampleStage: StageKey | null;
}

export interface SampleLogView {
  /** The student's samples, newest first. */
  samples: Sample[];
  /** The photo items the samples show (the engine filters by their palettes). */
  photoItems: Item[];
  photos: Record<UUID, SamplePhotoView>;
  /** Every project of the student's, the active ones first. */
  projects: SampleProjectOption[];
  /** The student's pictures, for "Choose from your Swatchbook" in the form. */
  pictures: ToolItemOption[];
  /** The color filter's dots: the photos' palettes, clustered as the Swatchbook's. */
  clusters: ColorCluster[];
}

const EMPTY_TILE: Hex = "#E6E8E1";

export function samplePhotoView(item: Item): SamplePhotoView {
  return {
    id: item.id,
    src: fileHref(item.storage_path),
    color: item.palette[0]?.hex ?? EMPTY_TILE,
    title: item.title,
    alt: altOf(item),
    width: item.width,
    height: item.height,
  };
}

/** The student's projects with their stages in order, the active ones first, then by their place. */
export function sampleProjects(t: Tables, owner: Profile): SampleProjectOption[] {
  return t.projects
    .filter((project) => project.owner_id === owner.id)
    .sort((a, b) => Number(a.status !== "active") - Number(b.status !== "active") || a.sort_order - b.sort_order)
    .map((project) => ({
      id: project.id,
      title: project.title,
      color: project.color,
      active: project.status === "active",
      stages: t.project_stages
        .filter((stage) => stage.project_id === project.id)
        .sort((a, b) => a.position - b.position)
        .map((stage) => ({ key: stage.stage, label: stage.label })),
      sampleStage: toolStageOf(t, project, "sample_log")?.key ?? null,
    }));
}

export function sampleLogView(t: Tables, owner: Profile): SampleLogView {
  const samples = sortSamples(t.samples.filter((sample) => sample.owner_id === owner.id));
  const ids = new Set(samples.flatMap((sample) => sample.photo_item_ids));
  const photoItems = t.items.filter((item) => item.owner_id === owner.id && ids.has(item.id));
  return {
    samples,
    photoItems,
    photos: Object.fromEntries(photoItems.map((item) => [item.id, samplePhotoView(item)])),
    projects: sampleProjects(t, owner),
    pictures: toolItems(t, owner),
    clusters: sampleColorClusters(samples, photoItems),
  };
}

export async function getSampleLog(): Promise<SampleLogView> {
  const { t, owner } = await getStudioSession();
  return sampleLogView(t, owner);
}
