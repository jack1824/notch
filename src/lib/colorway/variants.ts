import { nearestName } from "../palette";
import type { Item, PaletteColor, Project, Timestamp, UUID } from "../types";
import { asTarget, leadingColorName, mapAroundGround, mapToPalette, type FixedTargets } from "./mapping";
import type { Colorway, ColorwayVariant, PaletteSource, SourceColor } from "./types";

// The colorway grid of Colorway Studio (docs/mockups/Colorways.dc.html, script lines 87-115;
// docs/BRANCH_AI_PLAN.md §4.2, lines 107-114; docs/SCREENS.md §16, lines 239-245). Ported
// from the mockup's script:
// - The cards (C, lines 91-100): the original print first, then colorways, each with a name
//   and one target per source color. The plan asks for 6 to 8 colorways (§4.2, line 111);
//   the original comes on top, so the default 7 makes the mockup's grid of 8 cards (line 48).
// - The selected card's "Color mapping" (lines 107-111): a row per source color, from, to,
//   the target's name, and a lock (line 74). mappingRows() builds those rows.
// - "Regenerate unlocked" (line 30) and "Locked colors stay when you regenerate" (line 77):
//   regenerateUnlocked() keeps every locked row and gives the rest new colors.
//
// Where the mockup and the plan differ, the plan is followed:
// - The mockup maps four design parts (Background, Petals, Centre, Leaf), and two of them are
//   the same color (Raw khadi), which it then colors differently. The plan recolors by mapping
//   the print's colors, so parts that share a color always change together. Rows are named by
//   their color ("Background" for the ground, otherwise "Madder red").
// - The mockup's colorways are hand-picked and hand-named. Here they are named by their
//   leading color (leadingColorName in mapping.ts), with the next color when two would clash.
// - The mockup's colorways are hand-picked. Here they are generated from the chosen palette
//   sources (the project's palette, Swatchbook palettes, Assistant suggestions, manual picks):
//   first each palette's nearest match, then each palette color tried as the ground with the
//   others following by contrast, then the same with the motifs rotated. Duplicates are
//   skipped, so a small palette can give fewer cards than asked for (counts are never padded).
//
// Lock rules: a lock on a colorway keeps that row when the colorway is regenerated. A lock on
// the original means "keep this color as it is in every colorway". The original itself is
// never regenerated.

/**
 * Colorways to generate, the original not counted: the plan's 6 to 8. The default 7 and the
 * original make the mockup's grid of 8 cards (Colorways.dc.html:48).
 */
export const COLORWAY_COUNT = { min: 6, max: 8, default: 7 } as const;

export const ORIGINAL_NAME = "Original";

/** The ground row's label in the mapping list (Colorways.dc.html:108). */
export const BACKGROUND_LABEL = "Background";

/** One way to make a colorway from a palette: its nearest match, or around a ground. */
export interface Recipe {
  /** Index into the palette sources. */
  palette: number;
  /** The palette color used as the ground; null for the nearest match. */
  ground: number | null;
  /** How far the motifs are rotated (mapAroundGround). */
  rotation: number;
  /** Stable, for card keys: "project:…/nearest", "project:…/ground-2/turn-0". */
  key: string;
}

/**
 * Every recipe for these palette sources, best first and alternating between sources so the
 * first cards come from different palettes: each palette's nearest match, then grounds with
 * motifs matched by contrast, then the rotations.
 */
export function colorwayRecipes(palettes: readonly PaletteSource[]): Recipe[] {
  const recipes: Recipe[] = [];
  palettes.forEach((source, p) => {
    if (source.colors.length > 0) recipes.push({ palette: p, ground: null, rotation: 0, key: `${source.id}/nearest` });
  });
  const most = Math.max(0, ...palettes.map((source) => source.colors.length));
  for (let rotation = 0; rotation < Math.max(1, most - 1); rotation += 1) {
    for (let ground = 0; ground < most; ground += 1) {
      palettes.forEach((source, p) => {
        const size = source.colors.length;
        if (ground >= size || rotation >= Math.max(1, size - 1)) return;
        recipes.push({ palette: p, ground, rotation, key: `${source.id}/ground-${ground}/turn-${rotation}` });
      });
    }
  }
  return recipes;
}

function applyRecipe(
  sources: readonly SourceColor[],
  palettes: readonly PaletteSource[],
  recipe: Recipe,
  ground: number,
  fixed: FixedTargets,
): PaletteColor[] {
  const palette = palettes[recipe.palette].colors;
  return recipe.ground === null
    ? mapToPalette(sources, palette, { fixed })
    : mapAroundGround(sources, palette, { ground, groundTarget: recipe.ground, rotation: recipe.rotation, fixed });
}

/** Two colorways are the same when every row has the same hex. */
function signature(targets: readonly PaletteColor[]): string {
  return targets.map((target) => target.hex.toUpperCase()).join(",");
}

/** "Moss", or "Moss 2" when a card already has that name. */
function uniqueName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) return name;
  let n = 2;
  while (taken.has(`${name} ${n}`)) n += 1;
  return `${name} ${n}`;
}

/**
 * A card's name: its leading color ("Moss"); when another card has it, the next biggest
 * color joins ("Madder red and laterite"); numbers only as a last resort ("Moss 2").
 */
function cardName(targets: readonly PaletteColor[], sources: readonly SourceColor[], ground: number, taken: ReadonlySet<string>): string {
  const lead = leadingColorName(targets, sources, ground);
  if (!taken.has(lead)) return lead;
  const next = targets
    .map((target, index) => ({ target, index, count: sources[index]?.count ?? 0 }))
    .filter(({ target }) => target.name !== lead)
    .sort((a, b) => b.count - a.count || a.index - b.index)[0];
  if (next) {
    const pair = `${lead} and ${next.target.name.toLowerCase()}`;
    if (!taken.has(pair)) return pair;
  }
  return uniqueName(lead, taken);
}

const groundIn = (sources: readonly unknown[], ground: number | undefined) =>
  ground !== undefined && ground >= 0 && ground < sources.length ? ground : 0;

/** The print's own colors as a card. `keep` marks the colors to keep in every colorway. */
export function originalVariant(sources: readonly SourceColor[], keep: readonly boolean[] = []): ColorwayVariant {
  return {
    key: "original",
    name: ORIGINAL_NAME,
    targets: sources.map(asTarget),
    locks: sources.map((_, i) => keep[i] === true),
    original: true,
    paletteId: null,
    recipe: -1,
  };
}

/** The rows a colorway may not change: its own locks, then the colors the original keeps. */
function fixedRows(variant: ColorwayVariant, original: ColorwayVariant | undefined): (PaletteColor | null)[] {
  return variant.targets.map((target, i) => {
    if (variant.locks[i]) return target;
    if (original?.locks[i]) return original.targets[i];
    return null;
  });
}

export interface GenerateOptions {
  sources: readonly SourceColor[];
  palettes: readonly PaletteSource[];
  /** Colorways wanted, the original not counted; kept to 6–8. Default 7. */
  count?: number;
  /** The ground source color (backgroundIndex). Default 0, the biggest color. */
  ground?: number;
  /** Source colors to keep as they are in every colorway (the original's locks). */
  keep?: readonly boolean[];
  /** Start the grid with the original. Default true. */
  includeOriginal?: boolean;
}

/**
 * The colorway grid: the original, then `count` generated colorways (6 to 8), each different
 * from the rest and from the original. Fewer when the palettes cannot make that many.
 */
export function generateColorways({
  sources,
  palettes,
  count = COLORWAY_COUNT.default,
  ground,
  keep = [],
  includeOriginal = true,
}: GenerateOptions): ColorwayVariant[] {
  if (sources.length === 0) return [];
  const asked = Number.isFinite(count) ? Math.round(count) : COLORWAY_COUNT.default;
  const wanted = Math.min(COLORWAY_COUNT.max, Math.max(COLORWAY_COUNT.min, asked));
  const groundIndex = groundIn(sources, ground);
  const original = originalVariant(sources, keep);
  const fixed = fixedRows({ ...original, locks: sources.map(() => false) }, original);

  const variants: ColorwayVariant[] = includeOriginal ? [original] : [];
  const seen = new Set([signature(original.targets)]);
  const names = new Set(variants.map((variant) => variant.name));
  const recipes = colorwayRecipes(palettes);
  const cards = wanted + variants.length;
  for (let r = 0; r < recipes.length && variants.length < cards; r += 1) {
    const targets = applyRecipe(sources, palettes, recipes[r], groundIndex, fixed);
    const sig = signature(targets);
    if (seen.has(sig)) continue;
    seen.add(sig);
    const name = cardName(targets, sources, groundIndex, names);
    names.add(name);
    variants.push({
      key: recipes[r].key,
      name,
      targets,
      locks: sources.map(() => false),
      original: false,
      paletteId: palettes[recipes[r].palette].id,
      recipe: r,
    });
  }
  return variants;
}

export interface RegenerateOptions {
  sources: readonly SourceColor[];
  /** The palette sources to draw from now (the select may have changed since). */
  palettes: readonly PaletteSource[];
  ground?: number;
}

/**
 * "Regenerate unlocked" (Colorways.dc.html:30): every colorway with an unlocked row gets the
 * next recipe that makes a colorway not already on the grid, with its locked rows (and the
 * original's kept colors) unchanged. Fully locked colorways and the original stay. Each press
 * moves further through the recipes, wrapping round; a colorway with no new option left stays
 * as it is.
 */
export function regenerateUnlocked(variants: readonly ColorwayVariant[], { sources, palettes, ground }: RegenerateOptions): ColorwayVariant[] {
  const recipes = colorwayRecipes(palettes);
  if (recipes.length === 0 || sources.length === 0) return [...variants];
  const groundIndex = groundIn(sources, ground);
  const original = variants.find((variant) => variant.original);
  const seen = new Set(variants.map((variant) => signature(variant.targets)));
  const names = new Set(variants.map((variant) => variant.name));
  const keys = new Set(variants.map((variant) => variant.key));
  let cursor = (Math.max(-1, ...variants.map((variant) => variant.recipe)) + 1) % recipes.length;

  return variants.map((variant) => {
    if (variant.original || variant.locks.every(Boolean)) return variant;
    const fixed = fixedRows(variant, original);
    for (let step = 0; step < recipes.length; step += 1) {
      const index = (cursor + step) % recipes.length;
      const targets = applyRecipe(sources, palettes, recipes[index], groundIndex, fixed);
      const sig = signature(targets);
      if (seen.has(sig)) continue;
      seen.add(sig);
      cursor = (index + 1) % recipes.length;
      names.delete(variant.name);
      const name = cardName(targets, sources, groundIndex, names);
      names.add(name);
      keys.delete(variant.key);
      const key = uniqueName(recipes[index].key, keys);
      keys.add(key);
      return { ...variant, key, name, targets, locks: [...variant.locks], paletteId: palettes[recipes[index].palette].id, recipe: index };
    }
    return variant;
  });
}

/** The lock checkbox of one mapping row (Colorways.dc.html:74). */
export function toggleLock(variant: ColorwayVariant, index: number): ColorwayVariant {
  if (index < 0 || index >= variant.locks.length) return variant;
  return { ...variant, locks: variant.locks.map((locked, i) => (i === index ? !locked : locked)) };
}

/** Lock or unlock a whole colorway: "lock the ones you like" (docs/SCREENS.md §16, line 243). */
export function setAllLocks(variant: ColorwayVariant, locked: boolean): ColorwayVariant {
  return { ...variant, locks: variant.locks.map(() => locked) };
}

/**
 * A color the student picked by hand for one row: it is set and locked, so regenerating keeps
 * it. The original keeps the print's own colors, so it is returned unchanged.
 */
export function pickTarget(variant: ColorwayVariant, index: number, color: PaletteColor): ColorwayVariant {
  if (variant.original || index < 0 || index >= variant.targets.length) return variant;
  return {
    ...variant,
    targets: variant.targets.map((target, i) => (i === index ? asTarget(color) : target)),
    locks: variant.locks.map((locked, i) => (i === index ? true : locked)),
  };
}

/** The hint under the manual color field when what was typed is not a color. */
export const HEX_HINT = "Enter a color as a hex code, like #8E3328.";

/**
 * A color the student typed for "Pick colors myself": "#8e3328", "8E3328" or "#E6D" (short
 * form). Named by its nearest curated color (src/lib/palette.ts). null when it is not a hex
 * color; show HEX_HINT then.
 */
export function manualColor(input: string): PaletteColor | null {
  let value = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(value)) value = [...value].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  const hex = `#${value.toUpperCase()}`;
  return { name: nearestName(hex).name, hex };
}

export interface MappingRow {
  index: number;
  /** "Background" for the ground, otherwise the source color's name ("Madder red", "Madder red 2"). */
  part: string;
  from: string;
  fromName: string;
  to: string;
  toName: string;
  locked: boolean;
}

/** The selected card's "Color mapping" list (Colorways.dc.html:68-76, script line 111). */
export function mappingRows(sources: readonly SourceColor[], variant: ColorwayVariant, ground?: number): MappingRow[] {
  const groundIndex = groundIn(sources, ground);
  const taken = new Set<string>([BACKGROUND_LABEL]);
  return sources.map((source, i) => {
    const part = i === groundIndex ? BACKGROUND_LABEL : uniqueName(source.name, taken);
    taken.add(part);
    const target = variant.targets[i] ?? asTarget(source);
    return {
      index: i,
      part,
      from: source.hex,
      fromName: source.name,
      to: target.hex,
      toName: target.name,
      locked: variant.locks[i] === true,
    };
  });
}

export interface PaletteSourceInput {
  /** Projects whose palettes can be used; the current one comes first. */
  projects?: readonly Pick<Project, "id" | "title" | "palette">[];
  /** Swatchbook items; images with a palette become options. */
  items?: readonly Pick<Item, "id" | "kind" | "title" | "source_label" | "palette">[];
  /** Palettes from the Assistant chore "Suggest palettes from my references" (palettes only). */
  suggestions?: readonly (readonly PaletteColor[])[];
  /** The student's own picks. The option is always listed, even before any pick. */
  manual?: readonly PaletteColor[];
  /** The project being worked on: its palette is the first option, as in the mockup. */
  projectId?: UUID | null;
}

/** "Monsoon, reworked in khadi" → "Monsoon". */
function shortTitle(title: string): string {
  return title.split(",")[0].trim() || title.trim();
}

/**
 * The "Palette source" options (Colorways.dc.html:37-41): project palettes ("Monsoon project
 * palette"), Swatchbook palettes ("Swatchbook, Laterite wall after rain"), the Assistant's
 * suggestions, then "Pick colors myself". A palette with the same colors as an earlier option
 * is left out.
 */
export function paletteSources({ projects = [], items = [], suggestions = [], manual = [], projectId = null }: PaletteSourceInput): PaletteSource[] {
  const options: PaletteSource[] = [];
  const seen = new Set<string>();
  const add = (option: PaletteSource) => {
    if (option.colors.length === 0) return;
    const sig = option.colors.map((color) => color.hex.toUpperCase()).sort().join(",");
    if (seen.has(sig)) return;
    seen.add(sig);
    options.push(option);
  };

  const ordered = [...projects].sort((a, b) => Number(b.id === projectId) - Number(a.id === projectId));
  for (const project of ordered) {
    add({ id: `project:${project.id}`, kind: "project", label: `${shortTitle(project.title)} project palette`, colors: project.palette.map(asTarget) });
  }
  for (const item of items) {
    if (item.kind !== "image") continue;
    const about = item.title?.trim() || item.source_label?.trim() || item.palette.slice(0, 2).map((color) => color.name.toLowerCase()).join(" and ");
    add({ id: `item:${item.id}`, kind: "swatchbook", label: `Swatchbook, ${about}`, colors: item.palette.map(asTarget) });
  }
  suggestions.forEach((colors, n) => {
    add({ id: `assistant:${n + 1}`, kind: "assistant", label: `Assistant palette ${n + 1}`, colors: colors.map(asTarget) });
  });
  options.push({ id: "manual", kind: "manual", label: "Pick colors myself", colors: manual.map(asTarget) });
  return options;
}

export interface ColorwayIds {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  source_item_id: UUID;
  repeat_id?: UUID | null;
  output_item_id?: UUID | null;
  name?: string | null;
  created_at: Timestamp;
}

/** "Save to project" (Colorways.dc.html:79): the card as a `colorways` row. */
export function colorwayRecord(variant: ColorwayVariant, ids: ColorwayIds): Colorway {
  return {
    id: ids.id,
    owner_id: ids.owner_id,
    project_id: ids.project_id,
    source_item_id: ids.source_item_id,
    repeat_id: ids.repeat_id ?? null,
    palette: variant.targets.map(asTarget),
    output_item_id: ids.output_item_id ?? null,
    name: ids.name ?? null,
    created_at: ids.created_at,
  };
}

/**
 * A saved colorway back on the grid, over the print's colors quantized to the palette's length.
 * null when the counts differ (the print changed since it was saved).
 */
export function variantFromRecord(record: Colorway, sources: readonly SourceColor[], ground?: number): ColorwayVariant | null {
  if (record.palette.length !== sources.length || sources.length === 0) return null;
  const targets = record.palette.map(asTarget);
  return {
    key: `saved:${record.id}`,
    name: leadingColorName(targets, sources, groundIn(sources, ground)),
    targets,
    locks: targets.map(() => false),
    original: false,
    paletteId: null,
    recipe: -1,
  };
}
