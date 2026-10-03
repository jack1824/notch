import {
  COLORWAY_COUNT,
  generateColorways,
  regenerateUnlocked,
  setAllLocks,
  variantFromRecord,
  type Colorway,
  type ColorwayVariant,
  type PaletteSource,
  type SourceColor,
} from "@/lib/colorway";
import type { SavedColorwayView } from "@/lib/data/colorway";
import type { PaletteColor } from "@/lib/types";

// The colorway grid as Colorway Studio holds it, built only from the engine's steps
// (src/lib/colorway): the original first, then the project's saved colorways for this print
// (locked, so regenerating passes them by), then generated ones from the chosen palette.
// "Regenerate unlocked" and a new palette source go through regenerateUnlocked; when the
// grid is short of the plan's six colorways (an empty palette before), it is topped up with
// newly generated ones.

/**
 * The studio's page and a picture's print id, as src/lib/data/colorway.ts writes them (that
 * file reads the store, so the browser cannot import it).
 */
export const COLORWAYS_PATH = "/studio/tools/colorways";

export function itemPrintId(itemId: string): string {
  return `item:${itemId}`;
}

export const SAVED_PREFIX = "saved:";

export function savedKey(colorwayId: string): string {
  return `${SAVED_PREFIX}${colorwayId}`;
}

/** The saved colorway's id behind a card, or null for a card not saved yet. */
export function savedIdOf(key: string): string | null {
  return key.startsWith(SAVED_PREFIX) ? key.slice(SAVED_PREFIX.length) : null;
}

/** Two mappings are the same when every row has the same hex. */
export function signature(targets: readonly Pick<PaletteColor, "hex">[]): string {
  return targets.map((target) => target.hex.toUpperCase()).join(",");
}

/** The project's saved colorways for this print and color count, back on the grid, locked, under their own names. */
export function savedVariants(
  saved: readonly SavedColorwayView[],
  printId: string,
  sources: readonly SourceColor[],
  ground: number,
): ColorwayVariant[] {
  return saved.flatMap((row) => {
    if (row.printId !== printId) return [];
    const record: Colorway = {
      id: row.id,
      owner_id: "",
      project_id: "",
      source_item_id: "",
      repeat_id: null,
      palette: row.palette,
      output_item_id: null,
      name: null,
      created_at: row.createdAt,
    };
    const variant = variantFromRecord(record, sources, ground);
    // The name the student gave it, else its leading color's.
    return variant ? [{ ...setAllLocks(variant, true), key: savedKey(row.id), name: row.name?.trim() || variant.name }] : [];
  });
}

/** The saved colorways of this print made at another color count: "Saved with 3 colors". */
export function savedElsewhere(saved: readonly SavedColorwayView[], printId: string, count: number): SavedColorwayView[] {
  return saved.filter((row) => row.printId === printId && row.palette.length !== count);
}

const usable = (palette: PaletteSource | undefined): PaletteSource[] => (palette && palette.colors.length > 0 ? [palette] : []);

/** A fresh grid: the original, the saved colorways, then generated ones not already there. */
export function buildGrid(
  sources: readonly SourceColor[],
  ground: number,
  palette: PaletteSource | undefined,
  saved: readonly ColorwayVariant[],
): ColorwayVariant[] {
  // The plan's 6 to 8 colorways, saved ones counted, so a grid with one saved stays at eight cards.
  const count = Math.max(COLORWAY_COUNT.min, COLORWAY_COUNT.default - saved.length);
  const generated = generateColorways({
    sources,
    palettes: usable(palette),
    ground,
    count,
  });
  if (generated.length === 0) return [];
  const [original, ...rest] = generated;
  const taken = new Set([signature(original.targets), ...saved.map((variant) => signature(variant.targets))]);
  return [original, ...saved, ...rest.filter((variant) => !taken.has(signature(variant.targets)))];
}

/**
 * Adds newly generated colorways to a grid with fewer than `floor`, until it has the plan's
 * seven again. The colorways already there stay exactly as they are.
 */
function topUp(
  variants: readonly ColorwayVariant[],
  sources: readonly SourceColor[],
  ground: number,
  palettes: readonly PaletteSource[],
  floor: number,
): ColorwayVariant[] {
  const colorways = variants.filter((variant) => !variant.original).length;
  if (colorways >= floor || palettes.length === 0) return [...variants];
  const original = variants.find((variant) => variant.original);
  const fresh = generateColorways({
    sources,
    palettes,
    ground,
    keep: original?.locks ?? [],
    includeOriginal: false,
  });
  const taken = new Set(variants.map((variant) => signature(variant.targets)));
  const keys = new Set(variants.map((variant) => variant.key));
  const extra: ColorwayVariant[] = [];
  for (const variant of fresh) {
    if (colorways + extra.length >= COLORWAY_COUNT.default) break;
    if (taken.has(signature(variant.targets))) continue;
    let key = variant.key;
    for (let n = 2; keys.has(key); n += 1) key = `${variant.key}#${n}`;
    keys.add(key);
    taken.add(signature(variant.targets));
    extra.push({ ...variant, key });
  }
  return [...variants, ...extra];
}

/**
 * "Regenerate unlocked" with the chosen palette: every colorway with an unlocked color moves
 * on (regenerateUnlocked), and a grid short of six colorways is topped up with new ones.
 * `hold` is a card being saved: it stays as it is, with its own locks, so the save still
 * finds it when it comes back.
 */
export function refillGrid(
  variants: readonly ColorwayVariant[],
  sources: readonly SourceColor[],
  ground: number,
  palette: PaletteSource | undefined,
  hold: string | null = null,
): ColorwayVariant[] {
  const palettes = usable(palette);
  if (palettes.length === 0 || variants.length === 0) return [...variants];
  const held = hold ? variants.find((variant) => variant.key === hold) : undefined;
  const regenerated = regenerateUnlocked(
    held ? variants.map((variant) => (variant === held ? setAllLocks(variant, true) : variant)) : variants,
    { sources, palettes, ground },
  );
  const restored = held ? regenerated.map((variant) => (variant.key === held.key ? held : variant)) : regenerated;
  return topUp(restored, sources, ground, palettes, COLORWAY_COUNT.min);
}

/**
 * The grid after a colorway leaves it (a delete): new colorways fill it back to the plan's
 * seven, and every card already there stays as it is.
 */
export function topUpGrid(
  variants: readonly ColorwayVariant[],
  sources: readonly SourceColor[],
  ground: number,
  palette: PaletteSource | undefined,
): ColorwayVariant[] {
  if (variants.length === 0) return [];
  return topUp(variants, sources, ground, usable(palette), COLORWAY_COUNT.default);
}

/**
 * The select's labels, each one different: a label two palettes share ("Swatchbook,
 * Instagram" for two saved posts) gets the palette's first two colors, and a number when
 * those match too.
 */
export function distinctLabels(options: readonly Pick<PaletteSource, "id" | "label" | "colors">[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const option of options) count.set(option.label, (count.get(option.label) ?? 0) + 1);
  const labels = new Map<string, string>();
  const used = new Set<string>();
  for (const option of options) {
    let label = option.label;
    if ((count.get(option.label) ?? 0) > 1) {
      const colors = option.colors
        .slice(0, 2)
        .map((color) => color.name.toLowerCase())
        .join(" and ");
      if (colors) label = `${option.label}, ${colors}`;
    }
    const base = label;
    for (let n = 2; used.has(label); n += 1) label = `${base} (${n})`;
    used.add(label);
    labels.set(option.id, label);
  }
  return labels;
}

const VERSION = /, version (\d+)$/;

/**
 * The title of a colorway's picture when its changes are saved: each save adds a picture, so
 * each one says which version it is ("Ajrakh board, Laterite colorway, version 2"), counting
 * on from the picture it follows.
 */
export function versionedTitle(title: string, previous: string | null, max = 200): string {
  const found = previous ? VERSION.exec(previous) : null;
  const suffix = `, version ${found ? Number(found[1]) + 1 : 2}`;
  return `${title.replace(VERSION, "").slice(0, Math.max(1, max - suffix.length)).trimEnd()}${suffix}`;
}

/** The Repeat Maker for the project, open on the repeat being recolored when it is one. */
export function repeatMakerLink(base: string, repeatId: string | null): string {
  if (!repeatId) return base;
  return `${base}${base.includes("?") ? "&" : "?"}repeat=${encodeURIComponent(repeatId)}`;
}

/** The colorway's colors by area, each once: the saved picture's palette. */
export function colorsByArea(targets: readonly PaletteColor[]): string[] {
  return [...new Set(targets.map((target) => target.hex.toUpperCase()))];
}
