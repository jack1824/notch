import { STUDIO_TIME_ZONE } from "../dates";
import { colorClusters, inCluster, type ColorCluster } from "../swatchbook";
import type { Item, Project, UUID } from "../types";
import { formatNumber, formatRecipeRow } from "./recipe";
import type { Sample, SampleTechnique } from "./types";

// The Sample Log's library view (docs/BRANCH_AI_PLAN.md §4.4, lines 125-128; docs/SCREENS.md
// §17, lines 247-251; mockup docs/mockups/SampleLog.dc.html). The mockup's script is empty
// (lines 77-81), so this ports what its markup shows:
// - the filter row (line 38-41): a technique chip per technique in use after "All
//   techniques", then fibre chips, then the count ("86 samples");
// - the cards (lines 45-52): a photo, a title and a mono meta line;
// - the detail pane (lines 55-71): the title, the project and stage line, the spec rows.
// The plan adds what the mockup leaves out: color and project filters (§4.4, line 127; colors
// come from the photos' palettes, as the Swatchbook's filter row does) and a year view for the
// four-year library.
//
// Differences from the mockup, where the plan is followed:
// - Technique chips are the plan's techniques: "Dyed" where the mockup says "Natural dye"
//   (the plan's `dyed` covers any dye; "Natural dye" can be a tag), "Embroidery" for
//   `embroidered`. Only techniques in use get a chip, most used first.
// - The card's meta line follows SCREENS.md §17 (technique, fibre, GSM and yarn count), not
//   the mockup's "Block print  |  Natural dye".

/** The separator the mockups put between mono facts. */
export const META_SEPARATOR = "  |  ";

export const TECHNIQUES: readonly SampleTechnique[] = [
  "woven",
  "block_print",
  "screen_print",
  "digital_print",
  "dyed",
  "embroidered",
  "other",
];

const TECHNIQUE_LABELS: Record<SampleTechnique, string> = {
  woven: "Woven",
  block_print: "Block print",
  screen_print: "Screen print",
  digital_print: "Digital print",
  dyed: "Dyed",
  embroidered: "Embroidery",
  other: "Other",
};

/** "block_print" → "Block print". */
export function techniqueLabel(technique: SampleTechnique): string {
  return TECHNIQUE_LABELS[technique];
}

/** "All techniques", the first chip (SampleLog.dc.html:38). */
export const ALL_TECHNIQUES = "All techniques";

export interface Option<T> {
  value: T;
  label: string;
  count: number;
}

/** The technique chips: techniques in use, most used first (ties in the plan's order). */
export function techniqueOptions(samples: readonly Sample[]): Option<SampleTechnique>[] {
  return TECHNIQUES.map((technique) => ({
    value: technique,
    label: techniqueLabel(technique),
    count: samples.filter((sample) => sample.technique === technique).length,
  }))
    .filter((option) => option.count > 0)
    .sort((a, b) => b.count - a.count || TECHNIQUES.indexOf(a.value) - TECHNIQUES.indexOf(b.value));
}

/**
 * Fibres a chip can stand for, matched as whole words in the free-text fibre: "Cotton khadi"
 * is under both "Cotton" and "Khadi" (the mockup's chips, SampleLog.dc.html:40).
 */
export const FIBRE_TERMS = [
  "Cotton",
  "Khadi",
  "Silk",
  "Wool",
  "Linen",
  "Jute",
  "Hemp",
  "Ramie",
  "Banana",
  "Bamboo",
  "Viscose",
  "Modal",
  "Lyocell",
  "Polyester",
  "Nylon",
  "Acrylic",
] as const;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function fibreTermsIn(fibre: string): string[] {
  return FIBRE_TERMS.filter((term) => new RegExp(`\\b${escape(term)}\\b`, "i").test(fibre));
}

/** "tussar  silk " → "Tussar silk": a fibre outside the list becomes its own chip. */
function fibreChip(fibre: string): string {
  const text = fibre.trim().replace(/\s+/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

/** The fibres a sample's fibre text stands for: its terms from the list, else the text itself. */
export function fibresOf(sample: Pick<Sample, "fibre">): string[] {
  const fibre = sample.fibre?.trim();
  if (!fibre) return [];
  const terms = fibreTermsIn(fibre);
  return terms.length > 0 ? terms : [fibreChip(fibre)];
}

/** The fibre chips, most used first (ties in first-seen order). */
export function fibreOptions(samples: readonly Sample[]): Option<string>[] {
  const counts = new Map<string, number>();
  for (const sample of samples) for (const fibre of fibresOf(sample)) counts.set(fibre, (counts.get(fibre) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count], order) => ({ value, label: value, count, order }))
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .map(({ value, label, count }) => ({ value, label, count }));
}

/** The photo items of these samples, in the order their samples list them. */
function photosOf(samples: readonly Sample[], items: readonly Item[]): Item[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const seen = new Set<UUID>();
  const photos: Item[] = [];
  for (const sample of samples) {
    for (const id of sample.photo_item_ids) {
      const item = byId.get(id);
      if (item && !seen.has(id)) {
        seen.add(id);
        photos.push(item);
      }
    }
  }
  return photos;
}

/** The color filter dots: the samples' photo palettes, clustered as the Swatchbook's (src/lib/swatchbook.ts). */
export function sampleColorClusters(samples: readonly Sample[], items: readonly Item[], max = 7): ColorCluster[] {
  return colorClusters(photosOf(samples, items), max);
}

/** The project filter: projects with samples, most samples first, then "No project". */
export function projectOptions(samples: readonly Sample[], projects: readonly Pick<Project, "id" | "title">[]): Option<UUID | null>[] {
  const counts = new Map<UUID | null, number>();
  for (const sample of samples) counts.set(sample.project_id, (counts.get(sample.project_id) ?? 0) + 1);
  const titles = new Map(projects.map((project) => [project.id, project.title]));
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count, label: value === null ? "No project" : (titles.get(value) ?? "Other project") }))
    .sort((a, b) => Number(a.value === null) - Number(b.value === null) || b.count - a.count || a.label.localeCompare(b.label));
}

export interface SampleFilter {
  techniques: readonly SampleTechnique[];
  /** Fibre chips (fibreOptions values). */
  fibres: readonly string[];
  colors: readonly (Pick<ColorCluster, "members"> & Partial<Pick<ColorCluster, "names">>)[];
  /** Project ids; null stands for samples with no project. */
  projects: readonly (UUID | null)[];
  tags: readonly string[];
}

/** Nothing selected: every sample shows ("All techniques" on). */
export const NO_FILTER: SampleFilter = { techniques: [], fibres: [], colors: [], projects: [], tags: [] };

export function isFiltered(filter: SampleFilter): boolean {
  return Object.values(filter).some((selected: readonly unknown[]) => selected.length > 0);
}

/**
 * The samples that match. Within a group any selected chip matches; every group with a
 * selection must match. A color matches when one of the sample's photos has it, so a sample
 * without photos is hidden by a color filter.
 */
export function filterSamples(samples: readonly Sample[], filter: SampleFilter, items: readonly Item[] = []): Sample[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return samples.filter((sample) => {
    if (filter.techniques.length > 0 && !filter.techniques.includes(sample.technique)) return false;
    if (filter.fibres.length > 0) {
      const fibres = fibresOf(sample);
      if (!filter.fibres.some((fibre) => fibres.includes(fibre))) return false;
    }
    if (filter.projects.length > 0 && !filter.projects.includes(sample.project_id)) return false;
    if (filter.tags.length > 0 && !filter.tags.some((tag) => sample.tags.includes(tag))) return false;
    if (filter.colors.length > 0) {
      const photos = sample.photo_item_ids.map((id) => byId.get(id)).filter((item): item is Item => item !== undefined);
      if (!filter.colors.some((cluster) => photos.some((photo) => inCluster(photo, cluster)))) return false;
    }
    return true;
  });
}

/** Newest first (the default), or oldest first. Ties by id, so the order never jumps. */
export function sortSamples(samples: readonly Sample[], order: "newest" | "oldest" = "newest"): Sample[] {
  const sign = order === "newest" ? -1 : 1;
  return [...samples].sort(
    (a, b) => sign * (Date.parse(a.created_at) - Date.parse(b.created_at)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export interface SampleYear {
  /** "2026" */
  year: string;
  samples: Sample[];
}

/**
 * The four-year library by year, newest year first, newest samples first in each. The year is
 * read in the Studio's time zone (Asia/Kolkata, src/lib/dates.ts) unless a screen passes
 * another: the store writes created_at in UTC, so a sample logged just after midnight on 1
 * January in India belongs to the new year, not the old one.
 */
export function samplesByYear(samples: readonly Sample[], timeZone: string = STUDIO_TIME_ZONE): SampleYear[] {
  const format = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone });
  const yearOf = (createdAt: string) => {
    const time = Date.parse(createdAt);
    return Number.isNaN(time) ? createdAt.slice(0, 4) : format.format(time);
  };
  const years = new Map<string, Sample[]>();
  for (const sample of sortSamples(samples)) {
    const year = yearOf(sample.created_at);
    const list = years.get(year);
    if (list) list.push(sample);
    else years.set(year, [sample]);
  }
  return [...years.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) => ({ year, samples: list }));
}

/** "86 samples", "1 sample", "12 of 86 samples" while filtered, "No samples yet". */
export function sampleCountLabel(shown: number, total: number): string {
  if (total === 0) return "No samples yet";
  const noun = total === 1 ? "sample" : "samples";
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
}

/** First words of a fibre that are ordinary nouns, so a title may start them lowercase. */
const COMMON_FIBRE_WORDS = new Set([
  ...FIBRE_TERMS.map((term) => term.toLowerCase()),
  "mulberry",
  "tussar",
  "eri",
  "muga",
  "merino",
  "organic",
  "raw",
  "handspun",
  "handwoven",
  "handloom",
  "kora",
  "mercerised",
  "mercerized",
  "recycled",
  "undyed",
  "bleached",
  "unbleached",
  "pure",
  "blended",
]);

/**
 * The fibre as it reads inside a title: as the student wrote it, with only the first letter
 * lowered when the first word is an ordinary fibre word ("Cotton khadi" → "cotton khadi").
 * Names keep their capitals ("Assam silk", "BCI cotton").
 */
function fibreInTitle(fibre: string): string {
  const text = fibre.trim().replace(/\s+/g, " ");
  const first = text.split(" ")[0];
  const ordinary = COMMON_FIBRE_WORDS.has(first.toLowerCase()) && first.slice(1) === first.slice(1).toLowerCase();
  return ordinary ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** How a title reads for each technique, with the fibre and without. */
const TITLES: Record<SampleTechnique, (fibre: string | null) => string> = {
  woven: (fibre) => (fibre ? `Woven ${fibre}` : "Woven sample"),
  block_print: (fibre) => (fibre ? `Block print on ${fibre}` : "Block print"),
  screen_print: (fibre) => (fibre ? `Screen print on ${fibre}` : "Screen print"),
  digital_print: (fibre) => (fibre ? `Digital print on ${fibre}` : "Digital print"),
  dyed: (fibre) => (fibre ? `Dyed ${fibre}` : "Dyed sample"),
  embroidered: (fibre) => (fibre ? `Embroidery on ${fibre}` : "Embroidery"),
  other: (fibre) => (fibre ? `Sample of ${fibre}` : "Sample"),
};

/**
 * A card's title: its first photo's title ("Madder on khadi, test 4"), else one written from
 * the technique and fibre (see types.ts on the missing title column): "Block print on cotton
 * khadi", "Dyed eri silk from Assam", "Woven sample".
 */
export function sampleTitle(sample: Sample, items: readonly Pick<Item, "id" | "title">[] = []): string {
  for (const id of sample.photo_item_ids) {
    const title = items.find((item) => item.id === id)?.title?.trim();
    if (title) return title;
  }
  const fibre = sample.fibre?.trim();
  return TITLES[sample.technique](fibre ? fibreInTitle(fibre) : null);
}

/** The card's mono meta parts (docs/SCREENS.md §17): technique, fibre, "110 GSM", yarn count. Join with META_SEPARATOR. */
export function sampleMeta(sample: Sample): string[] {
  return [
    techniqueLabel(sample.technique),
    sample.fibre?.trim() || null,
    sample.gsm !== null ? `${formatNumber(sample.gsm)} GSM` : null,
    sample.yarn_count?.trim() || null,
  ].filter((part): part is string => part !== null);
}

export interface SpecRow {
  /** Stable and unique, for React keys: "fibre", "mordant", "recipe.2". */
  key: string;
  label: string;
  value: string;
}

/**
 * The detail pane's mono rows (SampleLog.dc.html:58-65): fibre, yarn count, GSM, mordant,
 * dye, then each recipe step ("Bath", "60 min at 70 °C"). Empty fields are left out.
 *
 * Each label shows once: when a recipe step has the label of the free-text mordant or dye
 * ("Mordant"), the two make one row at the step's place. The step's own text wins when it
 * names what went in; otherwise the free text leads ("Alum, 10% WOF, 60 min at 80 °C").
 */
export function sampleSpecRows(sample: Sample): SpecRow[] {
  const fields: SpecRow[] = [
    { key: "fibre", label: "Fibre", value: sample.fibre?.trim() ?? "" },
    { key: "yarn_count", label: "Yarn count", value: sample.yarn_count?.trim() ?? "" },
    { key: "gsm", label: "GSM", value: sample.gsm !== null ? formatNumber(sample.gsm) : "" },
    { key: "mordant", label: "Mordant", value: sample.mordant?.trim() ?? "" },
    { key: "dye", label: "Dye", value: sample.dye?.trim() ?? "" },
  ].filter((row) => row.value !== "");
  const byLabel = new Map(fields.map((row) => [row.label.toLowerCase(), row]));
  const merged = new Set<SpecRow>();
  const recipe: SpecRow[] = [];
  sample.recipe.forEach((row, i) => {
    const label = row.step.trim();
    let value = formatRecipeRow(row);
    const field = byLabel.get(label.toLowerCase());
    if (field && !merged.has(field)) {
      merged.add(field);
      if (!row.ingredient?.trim()) value = value ? `${field.value}, ${value}` : field.value;
    }
    if (label !== "" && value !== "") recipe.push({ key: `recipe.${i}`, label, value });
  });
  return [...fields.filter((row) => !merged.has(row)), ...recipe];
}

/**
 * The line under the detail title (SampleLog.dc.html:57): "Monsoon, reworked in khadi  |
 * Sampling stage", the project alone without a stage, or "Not linked to a project".
 */
export function sampleContext(project: Pick<Project, "title"> | null | undefined, stageLabel?: string | null): string {
  if (!project) return "Not linked to a project";
  const stage = stageLabel?.trim();
  return stage ? `${project.title}${META_SEPARATOR}${stage} stage` : project.title;
}

/**
 * Whether a sample may appear on public pages: only when it is linked to a published project
 * (docs/DATA_MODEL.md, lines 372-373).
 */
export function isPublicSample(sample: Pick<Sample, "project_id">, projects: readonly Pick<Project, "id" | "published_at">[]): boolean {
  if (sample.project_id === null) return false;
  return projects.some((project) => project.id === sample.project_id && project.published_at !== null);
}
