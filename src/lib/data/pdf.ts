import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { disciplineLabel } from "../disciplines";
import { garmentFor } from "../garment";
import { readTables } from "../store/db";
import type { Tables } from "../store/tables";
import type { Hex, PaletteColor, Profile, Project, TechPack, TemplateId, UUID } from "../types";
import { chaptersOf, pageCraftChapters, type ChapterView, type CraftChapterView, type PictureView } from "./public";
import { studioSession } from "./session";
import { generatorView, type StudioPictureView } from "./studio";

// What the PDF exports read (docs/BUILD_PLAN.md M7): the signed-in student's own project, as
// its chapters stand (published or not), and a project's tech pack. Owner-checked: another
// student's project is null, exactly like one that does not exist. The browser draws the
// PDF from this (src/lib/pdf), fetched from the route handlers beside the two tools.
//
// A visitor's "Download PDF" on a published project page reads publicProjectPdfView instead:
// published projects only, the portfolio's own copies of the pictures, and no picture
// credits (they carry the private page a picture was saved from; public pages show none).
// Both carry the craft studies the page shows, as chapters in the page's order.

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
  /**
   * The chapters exactly as the public project page shows them, in its order: the stages,
   * with each craft study the student added after the chapter it follows (craftPdfChapter).
   */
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
  /** The picture half: the first final look (its cut-out when it has one), else a tile in the project's color. */
  hero: PictureView;
  /** The two pictures under the text: the mood board's, then the project's palette colors. */
  supporting: PictureView[];
}

function fromStudio(picture: StudioPictureView): PictureView {
  return {
    id: picture.id,
    src: picture.cutoutSrc ?? picture.src,
    cutout: picture.cutoutSrc !== null,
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
  const preview = generatorView(t, owner, project.id);
  if (preview && preview.project.id === project.id) {
    const hero = preview.hero ? fromStudio(preview.hero) : colorTile(project.id, project.color);
    return {
      kicker: preview.kicker,
      body: preview.body,
      hero,
      supporting: coverSupporting(preview.supporting.map(fromStudio), project.palette, hero.color),
    };
  }
  return coverFromChapters(owner, project, chapters);
}

/**
 * The cover from the chapters alone, by the generator preview's rules: the description's
 * first clause (else the discipline) over the title, the mood board's text, the first final
 * look, then the mood board's pictures and the palette. For a project the generator does not
 * open, and for the public PDF, which never reads the owner's generator view.
 */
export function coverFromChapters(owner: Profile, project: Project, chapters: ChapterView[]): CoverView {
  const [clause, rest] = project.description.split(/,\s(.+)/);
  const mood = chapters.find((chapter) => chapter.palette !== null);
  const finalLook = chapters.find((chapter) => chapter.stage === "final")?.pictures[0];
  const hero = finalLook ?? colorTile(project.id, project.color);
  return {
    kicker: rest ? clause : disciplineLabel(owner.discipline),
    body: mood?.body ?? project.description,
    hero,
    supporting: coverSupporting(mood?.pictures ?? [], project.palette, hero.color),
  };
}

/**
 * A craft study chapter (the public page's CraftChapter) as a PDF chapter: its title for the
 * heading, "Craft study" in the running head, then where and when, the artisans who agreed to
 * be credited, the steps, the tools and materials, the motifs and the design interventions as
 * text, and the study's photos (each once) as the chapter's pictures. Pure.
 */
export function craftPdfChapter(craft: CraftChapterView): ChapterView {
  const motifs = craft.motifs.map((motif) => [motif.name, motif.meaning].filter(Boolean).join(": ")).filter(Boolean);
  const paragraphs = [
    craft.meta,
    craft.artisans ?? "",
    ...craft.steps.map((step) => [`${step.number} ${step.title}`.trim(), step.notes].filter(Boolean).join("\n")),
    craft.tools ? `Tools and materials\n${craft.tools}` : "",
    motifs.length > 0 ? `Motifs\n${motifs.join("\n")}` : "",
    craft.interventions ? `Design interventions\n${craft.interventions}` : "",
  ].filter((paragraph) => paragraph.trim());
  const pictures = new Map<string, PictureView>();
  for (const picture of [...craft.steps.flatMap((step) => step.pictures), ...craft.motifs.flatMap((motif) => (motif.picture ? [motif.picture] : []))]) {
    if (!pictures.has(picture.id)) pictures.set(picture.id, picture);
  }
  return {
    stage: craft.anchor,
    number: craft.number,
    label: craft.label,
    anchor: craft.anchor,
    title: craft.title,
    body: paragraphs.length > 0 ? paragraphs.join("\n\n") : null,
    pictures: [...pictures.values()],
    palette: null,
    techPack: null,
  };
}

/**
 * The stage chapters with the craft study chapters in page order (the public page's
 * pageEntries): each study right after the chapter it follows, in the student's order.
 */
export function withCraftChapters(chapters: readonly ChapterView[], crafts: readonly CraftChapterView[]): ChapterView[] {
  return [
    ...chapters.map((chapter, index) => ({ chapter, order: Number(chapter.number) || index + 1 })),
    ...crafts.map((craft) => ({ chapter: craftPdfChapter(craft), order: craft.after + 0.5 })),
  ]
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.chapter);
}

export function projectPdfView(t: Tables, owner: Profile, projectId: UUID): ProjectPdfView | null {
  const project = ownProject(t, owner, projectId);
  if (!project) return null;
  // The Studio's own files: the PDF is drawn in the owner's browser, published or not.
  const stageChapters = chaptersOf(t, project, { files: "studio" });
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
    cover: coverOf(t, owner, project, stageChapters),
    chapters: withCraftChapters(stageChapters, pageCraftChapters(t, project, "studio")),
  };
}

/** A picture without its credit (public data carries none). */
function withoutCredit(picture: PictureView): PictureView {
  const copy = { ...picture };
  delete copy.credit;
  return copy;
}

/**
 * The PDF a visitor downloads from a published project page: the same document the owner
 * exports, built from what the public page shows (the portfolio copies of its pictures), in
 * the project's saved template. null unless that student's project is published. Every
 * picture's credit is left out.
 */
export function publicProjectPdfView(t: Tables, username: string, slug: string): ProjectPdfView | null {
  const owner = t.profiles.find((profile) => profile.username === username);
  if (!owner) return null;
  const project = t.projects.find(
    (candidate) => candidate.owner_id === owner.id && candidate.slug === slug && candidate.published_at !== null,
  );
  if (!project) return null;
  const stageChapters = chaptersOf(t, project, { files: "portfolio" });
  const chapters = withCraftChapters(stageChapters, pageCraftChapters(t, project, "portfolio")).map((chapter) => ({
    ...chapter,
    pictures: chapter.pictures.map(withoutCredit),
  }));
  const cover = coverFromChapters(owner, project, stageChapters);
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
    cover: { ...cover, hero: withoutCredit(cover.hero), supporting: cover.supporting.map(withoutCredit) },
    chapters,
  };
}

/** A published project's PDF data for any visitor, or null when it is not published (or not there). */
export async function getPublicProjectPdf(username: string, slug: string): Promise<ProjectPdfView | null> {
  return publicProjectPdfView(await readTables(), username, slug);
}

export function techPackPdfView(t: Tables, owner: Profile, projectId: UUID): TechPackPdfView | null {
  const project = ownProject(t, owner, projectId);
  if (!project) return null;
  return {
    project: {
      id: project.id,
      title: project.title,
      slug: project.slug,
      garment: garmentFor(t.tech_packs.find((pack) => pack.project_id === project.id)?.look_name, project.title, project.description),
    },
    owner: { fullName: owner.full_name, discipline: disciplineLabel(owner.discipline) },
    techPack: t.tech_packs.find((pack) => pack.project_id === project.id) ?? null,
  };
}

const session = studioSession;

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
