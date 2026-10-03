import type { ChecklistItem, Item, PaletteColor, Profile, Project, ProjectItem, ProjectStage } from "../types";
import { COLORS as C } from "./colors";
import { ID, mockId } from "./ids";
import { stagesFromTemplate } from "./stages";

// Published work beyond Aditi's two own Studio projects, for the public pages (M2), and since
// B0 the v2 personas (docs/mockups/README-v2.md): Kora cotton is Aditi's third project in
// progress (stage 5 of 8, as WeaveStudio.dc.html shows) and still published; Kabir Menon is
// the Fashion Design student, his Indigo workwear in progress on the Fashion Design template
// (stage 7, Pattern, toile and fit, as FitLog.dc.html shows) and still published. Each project
// uses its owner's discipline template (src/lib/disciplines); Meera's knitwear, a branch with
// no template yet, uses the general one.
//
// - Aditi's "More work" (docs/mockups/Portfolio.dc.html:114-116): Chettinad tiles, Kora
//   cotton and Leaf, published and archived, so her portfolio lists four projects, as the
//   brand search panel says ("4 projects", Main.dc.html:242).
// - The other students on the homepage's graduate show (Main.dc.html:125-154): Kabir Menon,
//   Meera Iyer and Rhea D'Souza, with the titles, colors and disciplines given there. Kolam
//   is also the name of Aditi's knitwear project; two students can name projects alike.
// Titles, colors, one-line descriptions and disciplines come from the mockups; bios, years
// and cities are left empty where no mockup gives them. Every project has a hero item (the
// final look, a colored tile until real photos exist) and a brief, since publishing needs
// both (SCREENS.md, Workbench). The briefs and the final looks' titles are ours, kept short:
// a brief says what the project set out to do, never the description again, which already
// sits under the title.

export const SHOWCASE_ID = {
  kabir: mockId(102),
  meera: mockId(103),
  rhea: mockId(104),
  project: {
    chettinad: mockId(204),
    kora: mockId(205),
    leaf: mockId(206),
    kabirIndigo: mockId(207),
    meeraKolam: mockId(208),
    rheaMoss: mockId(209),
  },
} as const;

const ADITI = mockId(101);

export const showcaseProfiles: Profile[] = [
  {
    id: SHOWCASE_ID.kabir,
    username: "kabirmenon",
    full_name: "Kabir Menon",
    bio: "",
    discipline: "fashion_design",
    // StudioNav.dc.html (v2): "Fashion Design, final year".
    year: "Final year",
    city: "",
    available_from: null,
    portfolio_theme: "light",
    contact_email: null,
    instagram: null,
    linkedin: null,
    created_at: "2026-05-28T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.meera,
    username: "meeraiyer",
    full_name: "Meera Iyer",
    bio: "",
    discipline: "knitwear_design",
    year: "Final year",
    city: "Bengaluru",
    available_from: null,
    portfolio_theme: "light",
    contact_email: null,
    instagram: null,
    linkedin: null,
    created_at: "2026-06-03T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.rhea,
    username: "rheadsouza",
    full_name: "Rhea D'Souza",
    bio: "",
    discipline: "fashion_design",
    year: "",
    city: "",
    available_from: null,
    // A dark portfolio, so the portfolio_theme setting is visible in the prototype.
    portfolio_theme: "dark",
    contact_email: null,
    instagram: null,
    linkedin: null,
    created_at: "2026-06-11T10:00:00+05:30",
  },
];

interface ShowcaseSpec {
  id: string;
  owner: string;
  title: string;
  slug: string;
  description: string;
  /** The Brief chapter: what the project set out to do. */
  brief: string;
  /** The final look's title, which names its picture for screen readers. */
  finalLook: string;
  palette: PaletteColor[];
  sortOrder: number;
  status: Project["status"];
  publishedAt: string;
  /** The owner's discipline: picks the stage template. */
  discipline: string;
  /**
   * A project still in progress: the stages done so far and the current stage's checklist.
   * Without it every stage is done (a finished project).
   */
  progress?: { done: string[]; current: string; checklist: ChecklistItem[] };
  lookCount?: number;
  /** Stage ids start here; the hero item is heroItem. */
  stageBase: number;
  heroItem: number;
  createdAt: string;
}

const SPECS: ShowcaseSpec[] = [
  {
    id: SHOWCASE_ID.project.chettinad,
    owner: ADITI,
    title: "Chettinad tiles, a print study",
    slug: "chettinad-tiles-a-print-study",
    description: "Surface design, third year",
    brief: "Repeat prints drawn from the Athangudi floor tiles of Chettinad houses, cut down to four colors for block printing on cotton.",
    finalLook: "Tile repeat, printed on cotton",
    palette: [C.denim, C.riceWhite, C.madderRed, C.turmeric],
    sortOrder: 2,
    status: "archived",
    publishedAt: "2025-11-20T11:00:00+05:30",
    discipline: "textile_design",
    stageBase: 331,
    heroItem: 420,
    createdAt: "2025-08-04T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.project.kora,
    owner: ADITI,
    title: "Kora cotton, woven",
    slug: "kora-cotton-woven",
    description: "Craft cluster, Kanchipuram",
    brief: "Plain kora cotton woven with a handloom cluster in Kanchipuram, left undyed so the weave carries the cloth.",
    finalLook: "Kora cotton yardage, off the loom",
    palette: [C.kora, C.unbleached, C.rawKhadi, C.sand],
    sortOrder: 3,
    status: "active",
    publishedAt: "2026-02-14T11:00:00+05:30",
    discipline: "textile_design",
    progress: {
      done: ["brief", "research", "mood", "motif"],
      current: "develop",
      checklist: [
        { label: "Weave drafts", done: true },
        { label: "Yarn count and sett", done: true },
        { label: "A loom sample", done: false },
      ],
    },
    stageBase: 341,
    heroItem: 421,
    createdAt: "2025-12-01T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.project.leaf,
    owner: ADITI,
    title: "Leaf, a natural dye archive",
    slug: "leaf-a-natural-dye-archive",
    description: "Research project",
    brief: "An archive of dyes from leaves gathered on campus, each one tested on cotton and khadi and logged with its mordant.",
    finalLook: "Leaf dye swatches on cotton and khadi",
    palette: [C.moss, C.turmeric, C.rust, C.rawKhadi],
    sortOrder: 4,
    status: "archived",
    publishedAt: "2026-04-30T11:00:00+05:30",
    discipline: "textile_design",
    stageBase: 351,
    heroItem: 422,
    createdAt: "2026-03-02T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.project.kabirIndigo,
    owner: SHOWCASE_ID.kabir,
    title: "Indigo workwear, zero waste",
    slug: "indigo-workwear-zero-waste",
    description: "Zero-waste workwear cut from indigo-dyed cotton.",
    brief: "Workwear for the people who dye the cloth, cut to use the full width of the fabric and leave no offcuts.",
    finalLook: "The indigo work jacket",
    palette: [C.indigo, C.fadedDenim, C.unbleached, C.rustThread],
    sortOrder: 1,
    status: "active",
    publishedAt: "2026-09-18T11:00:00+05:30",
    discipline: "fashion_design",
    progress: {
      done: ["brief", "research", "concept", "ideation", "range", "materials"],
      current: "fit",
      checklist: [
        { label: "First toile", done: true },
        { label: "Fit notes for each look", done: false },
        { label: "Final patterns", done: false },
      ],
    },
    lookCount: 6,
    stageBase: 361,
    heroItem: 423,
    createdAt: "2026-06-20T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.project.meeraKolam,
    owner: SHOWCASE_ID.meera,
    title: "Kolam, knitted",
    slug: "kolam-knitted",
    description: "Knitwear built on the geometry of kolam.",
    brief: "The dot grids of morning kolam, knitted both as pattern and as structure, in yarns dyed with turmeric.",
    finalLook: "The kolam kurta, knitted",
    palette: [C.turmeric, C.riceWhite, C.templeOchre, C.kumkum],
    sortOrder: 1,
    status: "active",
    publishedAt: "2026-09-21T11:00:00+05:30",
    discipline: "knitwear_design",
    stageBase: 371,
    heroItem: 424,
    createdAt: "2026-06-25T10:00:00+05:30",
  },
  {
    id: SHOWCASE_ID.project.rheaMoss,
    owner: SHOWCASE_ID.rhea,
    title: "Moss, a tailoring study",
    slug: "moss-a-tailoring-study",
    description: "A tailoring study in moss wool.",
    brief: "One tailored trouser, worked through in a single moss wool from the waistband to the hem.",
    finalLook: "The moss wool trouser",
    palette: [C.moss, C.charcoal, C.sand, C.rust],
    sortOrder: 1,
    status: "active",
    publishedAt: "2026-09-24T11:00:00+05:30",
    discipline: "fashion_design",
    stageBase: 381,
    heroItem: 425,
    createdAt: "2026-07-01T10:00:00+05:30",
  },
];

export const showcaseProjects: Project[] = SPECS.map((spec) => ({
  id: spec.id,
  owner_id: spec.owner,
  title: spec.title,
  slug: spec.slug,
  description: spec.description,
  color: spec.palette[0].hex,
  palette: spec.palette,
  template: "editorial",
  due_date: null,
  look_count: spec.lookCount ?? null,
  sort_order: spec.sortOrder,
  status: spec.status,
  published_at: spec.publishedAt,
  verified_at: null,
  hero_item_id: mockId(spec.heroItem),
  discipline: spec.discipline,
  show_ai_log: true,
  created_at: spec.createdAt,
  updated_at: spec.publishedAt,
}));

/**
 * One row per template stage. A finished project has every stage done; a project in progress
 * has its done stages and the current stage's checklist. Only the brief has text.
 */
export const showcaseStages: ProjectStage[] = SPECS.flatMap((spec) => {
  const details: Record<string, { body?: string; completed_at?: string | null; checklist?: ChecklistItem[] }> = {
    brief: { body: spec.brief },
  };
  if (spec.progress) {
    for (const key of spec.progress.done) details[key] = { ...details[key], completed_at: spec.publishedAt };
    details[spec.progress.current] = { ...details[spec.progress.current], completed_at: null, checklist: spec.progress.checklist };
  }
  return stagesFromTemplate(spec.id, spec.stageBase, spec.discipline, details, spec.progress ? null : spec.publishedAt);
});

/** The final-look photo of each project: a colored tile until real images exist. */
export const showcaseItems: Item[] = SPECS.map((spec) => ({
  id: mockId(spec.heroItem),
  owner_id: spec.owner,
  kind: "image",
  title: spec.finalLook,
  note: null,
  alt_text: null,
  storage_path: null,
  cutout_path: null,
  url: null,
  source: "upload",
  source_label: null,
  credit: null,
  licence: null,
  source_ref: null,
  palette: spec.palette,
  tags: spec.palette.map((color) => color.name),
  width: 1600,
  height: 2000,
  canvas_x: null,
  canvas_y: null,
  canvas_rotation: null,
  created_at: spec.publishedAt,
}));

export const showcaseProjectItems: ProjectItem[] = [
  ...SPECS.map((spec) => ({
    project_id: spec.id,
    item_id: mockId(spec.heroItem),
    stage: "final",
    position: 0,
  })),
  // Kabir's workwear board (items.ts), on his references strip and in his research.
  { project_id: SHOWCASE_ID.project.kabirIndigo, item_id: ID.item.workwearBoard, stage: null, position: 0 },
  { project_id: SHOWCASE_ID.project.kabirIndigo, item_id: ID.item.workwearBoard, stage: "research", position: 0 },
];
