import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { disciplineLabel } from "../disciplines";
import { PLACEHOLDER_GARMENT } from "../mock";
import { readTables } from "../store/db";
import type { Tables } from "../store/tables";
import type { Hex, PaletteColor, Profile, Project, TechPack, TemplateId, UUID } from "../types";
import { currentStudentUsername } from "./persona";
import { chaptersOf, type ChapterView, type PictureView } from "./public";
import { generatorView, studentOf, type StudioPictureView } from "./studio";

// What the PDF exports read (docs/BUILD_PLAN.md M7): the signed-in student's own project, as
// its chapters stand (published or not), and a project's tech pack. Owner-checked: another
// student's project is null, exactly like one that does not exist. The browser draws the
// PDF from this (src/lib/pdf), fetched from the route handlers beside the two tools.

export interface ProjectPdfView {
  project: {
    id: UUID;
    title: string;
    slug: string;
    /** one line */
    description: string;
    color: Hex;
    palette: PaletteColor[];
    /** The template saved with the project; the generator passes the one on screen. */
    template: TemplateId;
  };
  owner: {
    fullName: string;
    /** "Textile design" */
    discipline: string;
    /** "Final year", or "" */
    year: string;
    /** "Chennai", or "" */
    city: string;
  };
  /** The cover, as the portfolio generator previews it (coverOf). */
  cover: CoverView;
  /** The chapters exactly as the public project page builds them. */
  chapters: ChapterView[];
}

export interface TechPackPdfView {
  project: { id: UUID; title: string; slug: string; garment: Garment };
  owner: { fullName: string; discipline: string };
  /** The pack as saved, or null when the project has none yet. */
  techPack: TechPack | null;
}

function ownProject(t: Tables, owner: Profile, projectId: UUID): Project | null {
  return t.projects.find((project) => project.id === projectId && project.owner_id === owner.id) ?? null;
}

function ownerOf(owner: Profile): ProjectPdfView["owner"] {
  return {
    fullName: owner.full_name,
    discipline: disciplineLabel(owner.discipline),
    year: owner.year,
    city: owner.city,
  };
}

/** The cover: the generator's preview page (src/components/studio/generator/TemplatePreview.tsx). */
export interface CoverView {
  /** The small line over the title: the description's first clause, else the discipline. */
  kicker: string;
  /** The paragraph: the mood board's text, else the description. */
  body: string;
  /** The picture half: the first final look, else the project's color; a color carries the project's garment flat. */
  hero: PictureView;
  /** The two pictures under the text: the mood board's, then the project's palette colors. */
  supporting: PictureView[];
}

function fromStudio(picture: StudioPictureView): PictureView {
  return {
    id: picture.id,
    src: picture.src,
    color: picture.color,
    garment: picture.garment,
    alt: picture.alt,
    width: picture.width,
    height: picture.height,
  };
}

function colorTile(id: string, color: Hex, garment: Garment | null = null): PictureView {
  return { id, src: null, color, garment, alt: null, width: 1600, height: 2000 };
}

/**
 * The two supporting pictures, as the generator's preview picks them
 * (src/components/studio/generator/Generator.tsx): the mood board's pictures, a color tile
 * never repeating a color, then the project's palette colors the hero does not already show.
 */
export function coverSupporting(mood: readonly PictureView[], palette: readonly PaletteColor[], heroColor: Hex): PictureView[] {
  const colors = new Set<string>();
  const supporting: PictureView[] = [];
  for (const picture of mood) {
    if (!picture.src && colors.has(picture.color)) continue;
    if (!picture.src) colors.add(picture.color);
    supporting.push(picture);
  }
  for (const color of palette) {
    if (color.hex === heroColor || colors.has(color.hex)) continue;
    colors.add(color.hex);
    supporting.push(colorTile(`palette-${color.hex}`, color.hex));
  }
  return supporting.slice(0, 2);
}

/**
 * The cover, derived as the generator's preview derives it (generatorView), so the PDF opens
 * on the page the student chose the template from. The generator shows active projects; for
 * any other project of the student's the same rules run on its chapters.
 */
function coverOf(t: Tables, owner: Profile, project: Project, chapters: ChapterView[]): CoverView {
  const garment = PLACEHOLDER_GARMENT[project.id] ?? "dress";
  const preview = generatorView(t, owner, project.id);
  if (preview && preview.project.id === project.id) {
    const hero = preview.hero
      ? { ...fromStudio(preview.hero), garment: preview.hero.src ? null : garment }
      : colorTile(project.id, project.color, garment);
    return {
      kicker: preview.kicker,
      body: preview.body,
      hero,
      supporting: coverSupporting(preview.supporting.map(fromStudio), project.palette, hero.color),
    };
  }
  const [clause, rest] = project.description.split(/,\s(.+)/);
  const mood = chapters.find((chapter) => chapter.palette !== null);
  const finalLook = chapters.find((chapter) => chapter.stage === "final")?.pictures[0];
  const hero = finalLook
    ? { ...finalLook, garment: finalLook.src ? null : garment }
    : colorTile(project.id, project.color, garment);
  return {
    kicker: rest ? clause : disciplineLabel(owner.discipline),
    body: mood?.body ?? project.description,
    hero,
    supporting: coverSupporting(mood?.pictures ?? [], project.palette, hero.color),
  };
}

export function projectPdfView(t: Tables, owner: Profile, projectId: UUID): ProjectPdfView | null {
  const project = ownProject(t, owner, projectId);
  if (!project) return null;
  const chapters = chaptersOf(t, project);
  return {
    project: {
      id: project.id,
      title: project.title,
      slug: project.slug,
      description: project.description,
      color: project.color,
      palette: project.palette,
      template: project.template,
    },
    owner: ownerOf(owner),
    cover: coverOf(t, owner, project, chapters),
    chapters,
  };
}

export function techPackPdfView(t: Tables, owner: Profile, projectId: UUID): TechPackPdfView | null {
  const project = ownProject(t, owner, projectId);
  if (!project) return null;
  return {
    project: {
      id: project.id,
      title: project.title,
      slug: project.slug,
      garment: PLACEHOLDER_GARMENT[project.id] ?? "dress",
    },
    owner: { fullName: owner.full_name, discipline: disciplineLabel(owner.discipline) },
    techPack: t.tech_packs.find((pack) => pack.project_id === project.id) ?? null,
  };
}

async function session(): Promise<{ t: Tables; owner: Profile }> {
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  return { t, owner: studentOf(t, username) };
}

/** The signed-in student's project for the PDF, or null when it is not theirs or not there. */
export async function getProjectPdf(projectId: UUID): Promise<ProjectPdfView | null> {
  const { t, owner } = await session();
  return projectPdfView(t, owner, projectId);
}

/** The signed-in student's tech pack for the PDF, or null when the project is not theirs or not there. */
export async function getTechPackPdf(projectId: UUID): Promise<TechPackPdfView | null> {
  const { t, owner } = await session();
  return techPackPdfView(t, owner, projectId);
}
