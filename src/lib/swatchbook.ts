import { hexToLab } from "./color";
import { NEUTRAL_CHROMA, referenceHex } from "./palette";
import type { Hex, Item, PaletteColor } from "./types";

// Swatchbook filtering (docs/SCREENS.md §5): the color filter row is built from the palettes
// of every saved item, clustered to about seven colors; tag chips come from the tags that
// are not color names; "Looks similar" is, for now, the items sharing the most palette
// colors. Pure functions, so the same rules run on mock data and on real items. A real
// picture's palette holds its own hexes, all different from every other picture's, so these
// work by color name (src/lib/palette.ts), which every saved palette shares.

/** Moved to ./color.ts (palette naming uses it too); still importable from here. */
export { hexToLab };

/**
 * "Someday" in "Add to project", the capture sheet and the share page: a tag until Someday has
 * its own page. The Swatchbook's own chips leave it out of an item's tags.
 */
export const SOMEDAY_TAG = "Someday";

/** CIE76 color difference: about 2 is just noticeable, over 20 reads as another color. */
export function deltaE(a: Hex, b: Hex): number {
  const [l1, a1, b1] = hexToLab(a);
  const [l2, a2, b2] = hexToLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** Colors closer than this (CIE76) join one filter dot. */
const CLUSTER_DISTANCE = 22;

export interface ColorCluster {
  /** Stable id: the seed color's hex (its name's reference hex in src/lib/palette.ts). */
  id: string;
  /** The name of the most used color in the cluster, e.g. "Madder red". */
  name: string;
  /** The seed color, drawn in the filter dot. */
  hex: Hex;
  /** Every palette hex that belongs to this cluster. */
  members: Hex[];
  /** Every palette name that belongs to this cluster: a picture read since the page loaded matches by name. */
  names: string[];
  /** How many palette entries across the items fall in it. */
  weight: number;
}

function imagesOf(items: readonly Item[]): Item[] {
  return items.filter((item) => item.kind === "image" && item.palette.length > 0);
}

/**
 * The filter row's colors: every palette color of every image, counted by name (the most
 * used names seed the groups, drawn in their reference color), grouped greedily by
 * perceptual distance, the `max` heaviest groups kept, ordered like a paint box: chromatic
 * colors by hue, then neutrals dark to light.
 */
export function colorClusters(items: readonly Item[], max = 7): ColorCluster[] {
  const byName = new Map<string, { name: string; hex: Hex; members: Set<Hex>; count: number }>();
  for (const item of imagesOf(items)) {
    for (const color of item.palette) {
      const hex = color.hex.toUpperCase();
      const entry = byName.get(color.name);
      if (entry) {
        entry.count += 1;
        entry.members.add(hex);
      } else {
        byName.set(color.name, { name: color.name, hex: referenceHex(color.name) ?? hex, members: new Set([hex]), count: 1 });
      }
    }
  }

  const byUse = [...byName.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const clusters: ColorCluster[] = [];
  for (const color of byUse) {
    let nearest: ColorCluster | null = null;
    let nearestDistance = Infinity;
    for (const cluster of clusters) {
      const distance = deltaE(cluster.hex, color.hex);
      if (distance < nearestDistance) {
        nearest = cluster;
        nearestDistance = distance;
      }
    }
    if (nearest && nearestDistance < CLUSTER_DISTANCE) {
      for (const hex of color.members) if (!nearest.members.includes(hex)) nearest.members.push(hex);
      nearest.names.push(color.name);
      nearest.weight += color.count;
    } else {
      clusters.push({
        id: color.hex,
        name: color.name,
        hex: color.hex,
        members: [...color.members],
        names: [color.name],
        weight: color.count,
      });
    }
  }

  const kept = [...clusters].sort((a, b) => b.weight - a.weight).slice(0, max);
  return kept.sort(paintBoxOrder);
}

function paintBoxOrder(a: ColorCluster, b: ColorCluster): number {
  const [la, aa, ba] = hexToLab(a.hex);
  const [lb, ab, bb] = hexToLab(b.hex);
  const neutralA = Math.hypot(aa, ba) < NEUTRAL_CHROMA;
  const neutralB = Math.hypot(ab, bb) < NEUTRAL_CHROMA;
  if (neutralA !== neutralB) return neutralA ? 1 : -1;
  if (neutralA) return la - lb;
  // Hue angle from red (0) round through yellow, green and blue.
  const hue = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI;
  const turn = (h: number) => (h < 15 ? h + 360 : h);
  return turn(hue(aa, ba)) - turn(hue(ab, bb));
}

/**
 * Whether an item has a palette color in the cluster: one of its hexes, or (for a picture
 * whose colors were read after the clusters were made) one of its names.
 */
export function inCluster(
  item: Pick<Item, "palette">,
  cluster: Pick<ColorCluster, "members"> & Partial<Pick<ColorCluster, "names">>,
): boolean {
  return item.palette.some(
    (color) => cluster.members.includes(color.hex.toUpperCase()) || (cluster.names?.includes(color.name) ?? false),
  );
}

/**
 * The tag chips: tags that are not one of the item's own color names, most used first
 * (ties keep the order they were first saved in).
 */
export function tagOptions(items: readonly Item[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const colorNames = new Set(item.palette.map((color) => color.name));
    for (const tag of item.tags) {
      if (!colorNames.has(tag)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count], order) => ({ tag, count, order }))
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .map(({ tag }) => tag);
}

export interface SwatchFilter {
  /** Selected clusters: an item matches if it has a color in any of them. */
  colors: readonly (Pick<ColorCluster, "members"> & Partial<Pick<ColorCluster, "names">>)[];
  /** Selected tags: an item matches if it has any of them. */
  tags: readonly string[];
}

/**
 * Items that match the filter. Within colors and within tags any match counts; both groups
 * must match when both are set. Notes have no palette, so a color filter hides them.
 */
export function filterItems<T extends Pick<Item, "palette" | "tags">>(
  items: readonly T[],
  { colors, tags }: SwatchFilter,
): T[] {
  return items.filter(
    (item) =>
      (colors.length === 0 || colors.some((cluster) => inCluster(item, cluster))) &&
      (tags.length === 0 || tags.some((tag) => item.tags.includes(tag))),
  );
}

/**
 * "Looks similar" (docs/SCREENS.md §5, until visual search exists): other images sharing
 * the most palette color names with this one, most recent first on ties. Items sharing none
 * are left out.
 */
export function looksSimilar<T extends Pick<Item, "id" | "kind" | "palette" | "created_at">>(
  item: T,
  items: readonly T[],
  limit = 4,
): T[] {
  const own = new Set(item.palette.map((color: PaletteColor) => color.name));
  return items
    .filter((other) => other.id !== item.id && other.kind === "image")
    .map((other) => ({
      other,
      shared: new Set(other.palette.map((color) => color.name).filter((name) => own.has(name))).size,
    }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || b.other.created_at.localeCompare(a.other.created_at))
    .slice(0, limit)
    .map(({ other }) => other);
}

/** Cutting table cards show images at a sixth of their pixel size (src/lib/mock/items.ts). */
const TABLE_SCALE = 6;
/**
 * The largest image block on the table, just over the mockup's largest card (a 1600 x 2000
 * photo, 267 x 333). A phone photo (4032 x 3024) is scaled down to fit, keeping its shape.
 */
const TABLE_MAX = { width: 270, height: 340 } as const;

/** The image block of a cutting table card, in table px, for an image of this pixel size. */
export function tableCardSize(width: number, height: number): { tableWidth: number; tableHeight: number } {
  const w = width / TABLE_SCALE;
  const h = height / TABLE_SCALE;
  const fit = Math.min(1, TABLE_MAX.width / w, TABLE_MAX.height / h);
  return { tableWidth: Math.round(w * fit), tableHeight: Math.round(h * fit) };
}
