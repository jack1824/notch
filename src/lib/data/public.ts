import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { sourceCaption } from "../captions";
import { disciplineLabel, templateStageOf } from "../disciplines";
import { fileHref } from "../files";
import { ID, PLACEHOLDER_GARMENT, SHOWCASE_ID } from "../mock";
import { countedStages } from "../progress";
import { readTables } from "../store/db";
import type { Tables } from "../store/tables";
import type { Hex, Item, PaletteColor, Profile, Project, StageKey, UUID } from "../types";

// What the public pages (homepage, portfolio, project page) read: the local store (L0), and
// Supabase from M4, without the pages changing. Each page has a pure builder that takes the
// tables (tested on the seed) and an async getter that reads the store. Only published
// projects ever leave this module (docs/SCREENS.md: "published projects only").

/** A picture on a public page: the stored image, or for an item without one (the seed's) a
 *  color tile, with a garment flat when the mockups draw one. */
export interface PictureView {
  id: UUID;
  /** The stored image (fileHref), or null for an item without a file (the seed's). */
  src: string | null;
  color: Hex;
  garment: Garment | null;
  /** Alt text when the picture says something; null when it is decorative. */
  alt: string | null;
  /**
   * Where a picture saved from someone else came from (Pinterest, Instagram, a website): the
   * credit's words ("Pinterest, Ajrakh board") and the page to link, when there is one. null
   * for the student's own pictures (uploads, camera, gallery shares). Data only for now: no
   * page shows credits until their placement is approved. Always set by this module's
   * builders; optional so a picture built elsewhere (the PDF's cover) need not carry one.
   */
  credit?: PictureCredit | null;
  width: number;
  height: number;
}

export interface PictureCredit {
  label: string;
  /** The page it was saved from (http or https only), or null. */
  href: string | null;
}

export interface ProjectCardView {
  id: UUID;
  title: string;
  description: string;
  href: string;
  hero: PictureView;
  verified: boolean;
  owner: { fullName: string; username: string; discipline: string };
}

export interface TechPackExcerptView {
  lookName: string;
  /** The sample size and the one before it, as in the portfolio excerpt (S, M). */
  sizes: string[];
  rows: { code: string; name: string; values: (number | undefined)[]; tolerance: number }[];
  garment: Garment;
}

export interface ChapterView {
  stage: StageKey;
  /** "01" to "07" */
  number: string;
  label: string;
  /** Anchor id on the page: the stage key, e.g. "mood". */
  anchor: string;
  /** The custom chapter title, or null to use the stage label. */
  title: string | null;
  body: string | null;
  pictures: PictureView[];
  /** The named palette, shown in the mood board chapter. */
  palette: PaletteColor[] | null;
  techPack: TechPackExcerptView | null;
}

export interface PortfolioView {
  profile: Profile;
  projects: ProjectCardView[];
}

export interface ProjectPageView {
  profile: Profile;
  project: ProjectCardView & { palette: PaletteColor[] };
  chapters: ChapterView[];
  moreWork: ProjectCardView[];
}

export interface ShowcaseEntryView {
  card: ProjectCardView;
}

const isPublished = (project: Project) => project.published_at !== null;

function profileBy(t: Tables, predicate: (profile: Profile) => boolean): Profile | null {
  return t.profiles.find(predicate) ?? null;
}

function itemById(t: Tables, id: UUID | null): Item | null {
  return (id && t.items.find((item) => item.id === id)) || null;
}

/** The page an item was saved from, when it is a web address. */
function webHref(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * The credit for a picture saved from someone else: one from Pinterest, Instagram or a
 * website, or shared to Notch with the page it came from. "Saved from", not "by": a pinner
 * is often not the maker. null for the student's own pictures.
 */
export function creditOf(item: Pick<Item, "source" | "source_label" | "url">): PictureCredit | null {
  const href = webHref(item.url);
  const fromOthers = item.source === "pinterest" || item.source === "instagram" || item.source === "web";
  if (!fromOthers && !(item.source === "share_sheet" && href)) return null;
  return { label: sourceCaption(item), href };
}

/** A picture's name for screen readers: the student's description, then its title; null when decorative. */
export function publicAltOf(item: Pick<Item, "alt_text" | "title">): string | null {
  return item.alt_text?.trim() || item.title?.trim() || null;
}

function pictureOf(item: Item, garment: Garment | null, alt: string | null): PictureView {
  return {
    id: item.id,
    src: fileHref(item.storage_path),
    color: item.palette[0]?.hex ?? "#E6E8E1",
    garment,
    alt,
    credit: creditOf(item),
    width: item.width,
    height: item.height,
  };
}

/**
 * The project's lead picture. Decorative (alt null): wherever it appears, the project title
 * sits right beside it (the project page's h2, the portfolio's lead card and tiles, the
 * graduate show caption), so naming it too would read the title twice. The same photo is
 * named once, by its own title, in the Final looks chapter.
 */
function heroOf(t: Tables, project: Project): PictureView {
  const garment = PLACEHOLDER_GARMENT[project.id] ?? null;
  const item = itemById(t, project.hero_item_id);
  if (item) return pictureOf(item, garment, null);
  return { id: project.id, src: null, color: project.color, garment, alt: null, credit: null, width: 1600, height: 2000 };
}

function cardOf(t: Tables, project: Project, owner: Profile): ProjectCardView {
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    href: `/${owner.username}/${project.slug}`,
    hero: heroOf(t, project),
    verified: project.verified_at !== null,
    owner: { fullName: owner.full_name, username: owner.username, discipline: disciplineLabel(owner.discipline) },
  };
}

function publishedProjectsOf(t: Tables, owner: Profile): Project[] {
  return t.projects
    .filter((project) => project.owner_id === owner.id && isPublished(project))
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** "Bust, 2.5 below armhole" reads "Bust" in the excerpt (Portfolio.dc.html:101-104). */
function shortName(name: string): string {
  return name.split(",")[0].trim();
}

function techPackExcerptOf(t: Tables, project: Project): TechPackExcerptView | null {
  const pack = t.tech_packs.find((candidate) => candidate.project_id === project.id);
  if (!pack) return null;
  const sampleIndex = Math.max(0, pack.sizes.indexOf(pack.sample_size));
  const sizes = pack.sizes.slice(Math.max(0, sampleIndex - 1), sampleIndex + 1);
  return {
    lookName: pack.look_name,
    sizes,
    rows: pack.measurements.slice(0, 4).map((row) => ({
      code: row.code,
      name: shortName(row.name),
      values: sizes.map((size) => row.values[size]),
      tolerance: row.tolerance,
    })),
    garment: PLACEHOLDER_GARMENT[project.id] ?? "dress",
  };
}

/**
 * The project's chapters: its own stages (its discipline's template, renamed or custom ones
 * included), skipped ones left out, numbered 01 to N in order, and only those with content
 * (SCREENS.md, 2). The palette shows on the template's mood board stage and the tech pack
 * excerpt on the stage whose tools include the tech pack builder, whatever their keys.
 */
export function chaptersOf(t: Tables, project: Project): ChapterView[] {
  const stages = countedStages(
    t.project_stages
      .filter((stage) => stage.project_id === project.id)
      .sort((a, b) => a.position - b.position),
  );
  const heroGarment = PLACEHOLDER_GARMENT[project.id] ?? null;

  return stages.flatMap((stage, index) => {
    const key = stage.stage;
    const template = templateStageOf(project.discipline, key);
    const pictures = t.project_items
      .filter((link) => link.project_id === project.id && link.stage === key)
      .sort((a, b) => a.position - b.position)
      .map((link) => itemById(t, link.item_id))
      .filter((item): item is Item => item !== null && item.kind === "image")
      .map((item) =>
        // The final look is the hero: it keeps the garment flat that stands in for the photo.
        // A picture is named by the student's description of it, then its title; one with
        // neither stays decorative (docs/BUILD_PLAN.md, M5).
        pictureOf(item, key === "final" ? heroGarment : null, publicAltOf(item)),
      );
    const techPack = template?.tools.includes("tech_pack") ? techPackExcerptOf(t, project) : null;
    const palette = template?.showsPalette && pictures.length > 0 ? project.palette : null;
    const hasContent = Boolean(stage.title || stage.body || pictures.length || techPack);
    if (!hasContent) return [];

    return [
      {
        stage: key,
        number: String(index + 1).padStart(2, "0"),
        label: stage.label,
        anchor: key,
        title: stage.title,
        body: stage.body,
        pictures,
        palette,
        techPack,
      },
    ];
  });
}

/** A student's public portfolio, or null when there is no such student. */
export async function getPortfolio(username: string): Promise<PortfolioView | null> {
  return portfolioView(await readTables(), username);
}

export function portfolioView(t: Tables, username: string): PortfolioView | null {
  const profile = profileBy(t, (candidate) => candidate.username === username);
  if (!profile) return null;
  return { profile, projects: publishedProjectsOf(t, profile).map((project) => cardOf(t, project, profile)) };
}

/** A published project page, or null when the student or the published project is missing. */
export async function getProjectPage(username: string, slug: string): Promise<ProjectPageView | null> {
  return projectPageView(await readTables(), username, slug);
}

export function projectPageView(t: Tables, username: string, slug: string): ProjectPageView | null {
  const profile = profileBy(t, (candidate) => candidate.username === username);
  if (!profile) return null;
  const published = publishedProjectsOf(t, profile);
  const project = published.find((candidate) => candidate.slug === slug);
  if (!project) return null;

  return {
    profile,
    project: { ...cardOf(t, project, profile), palette: project.palette },
    chapters: chaptersOf(t, project),
    moreWork: published.filter((other) => other.id !== project.id).map((other) => cardOf(t, other, profile)),
  };
}

/**
 * The homepage's graduate show (Main.dc.html:119-156), in the mockup's order: one large
 * tile, a column of two, one tall tile.
 */
const SHOWCASE_ORDER: UUID[] = [
  ID.project.monsoon,
  SHOWCASE_ID.project.kabirIndigo,
  SHOWCASE_ID.project.meeraKolam,
  SHOWCASE_ID.project.rheaMoss,
];

export async function getShowcase(): Promise<ShowcaseEntryView[]> {
  return showcaseView(await readTables());
}

export function showcaseView(t: Tables): ShowcaseEntryView[] {
  return SHOWCASE_ORDER.flatMap((projectId) => {
    const project = t.projects.find((candidate) => candidate.id === projectId);
    const owner = project && profileBy(t, (candidate) => candidate.id === project.owner_id);
    if (!project || !owner || !isPublished(project)) return [];
    return [{ card: cardOf(t, project, owner) }];
  });
}
