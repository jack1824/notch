import { chromaOf, ciede2000, hexToLab, type Lab } from "../color";
import type { Hex, PaletteColor } from "../types";
import type { SourceColor } from "./types";

// Mapping a print's source colors onto a target palette (docs/BRANCH_AI_PLAN.md §4.2, line
// 110: "Recolor by mapping each source color to a target palette from the Swatchbook, the
// project, or manual picks"; docs/mockups/README-v2.md, line 30: "mapping of source colors
// to target palettes, with per-color locks"). A mapping is a list of targets, one per source
// color, in the source colors' order: the shape the `colorways.palette` column stores.
//
// Two ways to map, both deterministic:
// - Nearest (mapToPalette): each source color takes the palette color closest to it
//   (CIEDE2000, src/lib/color.ts), the biggest areas choosing first. By default each palette
//   color is shared as little as the counts allow, so two source colors only merge when the
//   palette is smaller than the print's color count.
// - Around a ground (mapAroundGround): one palette color becomes the ground and the others
//   follow by contrast, so the motif that stood out most from the old ground stands out most
//   from the new one. This is how the mockup's colorways read (Colorways.dc.html:91-100):
//   "Night indigo" puts the print's light ground dark and its dark motifs light.
//
// Fixed rows (a lock, or a color the student picked by hand) are never changed by either.

/** A target per source color, or null (or a hole) where the source is free to change. */
export type FixedTargets = readonly (PaletteColor | null | undefined)[];

function labCache(): (hex: Hex) => Lab {
  const cache = new Map<string, Lab>();
  return (hex) => {
    const key = hex.toUpperCase();
    let lab = cache.get(key);
    if (!lab) {
      lab = hexToLab(key);
      cache.set(key, lab);
    }
    return lab;
  };
}

const sameHex = (a: Hex, b: Hex) => a.toUpperCase() === b.toUpperCase();

/** A palette color as a stored target: name kept, hex uppercase, a fresh object. */
export function asTarget(color: Pick<PaletteColor, "name" | "hex">): PaletteColor {
  return { name: color.name, hex: color.hex.toUpperCase() };
}

/** Free source indices, the biggest areas first (ties by position). */
function freeByArea(sources: readonly Pick<SourceColor, "count">[], result: readonly (PaletteColor | null)[]): number[] {
  return sources
    .map((source, index) => ({ index, count: source.count }))
    .filter(({ index }) => result[index] === null)
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .map(({ index }) => index);
}

export interface MapOptions {
  /** Rows kept as they are: locked rows and the student's own picks. */
  fixed?: FixedTargets;
  /**
   * Share palette colors as little as possible (default true): with at least as many palette
   * colors as source colors, every source color gets its own. False maps each source color to
   * its nearest palette color even when several land on one.
   */
  distinct?: boolean;
}

/**
 * Each source color to its nearest palette color (CIEDE2000), the biggest areas choosing
 * first. Fixed rows stay; a fixed color that is in the palette counts as used. With an empty
 * palette the free rows keep their own colors.
 */
export function mapToPalette(
  sources: readonly SourceColor[],
  palette: readonly PaletteColor[],
  { fixed = [], distinct = true }: MapOptions = {},
): PaletteColor[] {
  const result: (PaletteColor | null)[] = sources.map((_, i) => (fixed[i] ? asTarget(fixed[i]) : null));
  if (palette.length === 0) return result.map((target, i) => target ?? asTarget(sources[i]));

  const lab = labCache();
  const uses = palette.map((color) => result.filter((target) => target && sameHex(target.hex, color.hex)).length);
  const cap = distinct ? Math.ceil(sources.length / palette.length) : Infinity;

  for (const i of freeByArea(sources, result)) {
    const pick = (respectCap: boolean) => {
      let best = -1;
      let bestDistance = Infinity;
      palette.forEach((color, t) => {
        if (respectCap && uses[t] >= cap) return;
        const distance = ciede2000(lab(sources[i].hex), lab(color.hex));
        if (distance < bestDistance) {
          best = t;
          bestDistance = distance;
        }
      });
      return best;
    };
    // Every palette color can be at its cap when the student fixed several rows to one color.
    const capped = pick(true);
    const t = capped >= 0 ? capped : pick(false);
    result[i] = asTarget(palette[t]);
    uses[t] += 1;
  }
  return result as PaletteColor[];
}

/** L*, 0 (black) to 100 (white). */
export function lightnessOf(hex: Hex): number {
  return hexToLab(hex)[0];
}

export interface GroundOptions {
  /** The source color that is the print's ground (backgroundIndex in quantize.ts). */
  ground: number;
  /** The palette color that becomes the new ground. */
  groundTarget: number;
  /**
   * 0 matches contrast for contrast. Each step moves every motif one place down the palette's
   * contrast order (wrapping), for more colorways from one palette.
   */
  rotation?: number;
  fixed?: FixedTargets;
}

/**
 * A colorway built around a new ground: the ground source takes `palette[groundTarget]` (or
 * keeps its fixed color), and the other free source colors, ranked by how far their lightness
 * is from the old ground, take the remaining palette colors ranked by how far theirs is from
 * the new ground. With fewer palette colors than motifs, neighbours in the ranking share.
 */
export function mapAroundGround(
  sources: readonly SourceColor[],
  palette: readonly PaletteColor[],
  { ground, groundTarget, rotation = 0, fixed = [] }: GroundOptions,
): PaletteColor[] {
  const result: (PaletteColor | null)[] = sources.map((_, i) => (fixed[i] ? asTarget(fixed[i]) : null));
  if (sources.length === 0) return [];
  if (palette.length === 0) return result.map((target, i) => target ?? asTarget(sources[i]));
  if (ground < 0 || ground >= sources.length) throw new Error(`No source color at ${ground}`);
  if (groundTarget < 0 || groundTarget >= palette.length) throw new Error(`No palette color at ${groundTarget}`);

  const lab = labCache();
  const groundColor = result[ground] ?? asTarget(palette[groundTarget]);
  result[ground] = groundColor;

  const used = result.filter((target): target is PaletteColor => target !== null);
  const notGround = palette.filter((color) => !sameHex(color.hex, groundColor.hex));
  const unused = notGround.filter((color) => !used.some((target) => sameHex(target.hex, color.hex)));
  // Fall back to reuse rather than leave a motif with nothing: a one-color palette paints all.
  const pool = unused.length > 0 ? unused : notGround.length > 0 ? notGround : [...palette];

  const oldGround = lab(sources[ground].hex)[0];
  const newGround = lab(groundColor.hex)[0];
  const motifs = freeByArea(sources, result)
    .map((index) => ({ index, contrast: Math.abs(lab(sources[index].hex)[0] - oldGround) }))
    // Stable sort: equal contrast keeps the biggest area first.
    .sort((a, b) => b.contrast - a.contrast);
  const targets = pool
    .map((color, order) => ({ color, order, contrast: Math.abs(lab(color.hex)[0] - newGround) }))
    .sort((a, b) => b.contrast - a.contrast || a.order - b.order);

  const m = motifs.length;
  const n = targets.length;
  const shift = ((Math.trunc(rotation) % n) + n) % n;
  motifs.forEach(({ index }, rank) => {
    const base = m <= n ? rank : Math.floor((rank * n) / m);
    result[index] = asTarget(targets[(base + shift) % n].color);
  });
  return result as PaletteColor[];
}

/** Light neutrals (raw khadi, rice white, sand) make a ground, not a colorway's name. */
const LIGHT = 75;
const NEUTRAL = 25;
const CHROMATIC = 15;

/**
 * A colorway's name, as the mockup names its cards (Colorways.dc.html:93-99): its ground's
 * name ("Monsoon grey", "Moss", "Charcoal"), unless the ground is a light neutral, then its
 * biggest colorful motif ("Turmeric" on rice white, "Kumkum" on ivory).
 */
export function leadingColorName(
  targets: readonly PaletteColor[],
  sources: readonly Pick<SourceColor, "count">[],
  ground: number,
): string {
  const groundColor = targets[ground];
  if (!groundColor) return targets[0]?.name ?? "Colorway";
  const groundLab = hexToLab(groundColor.hex);
  if (groundLab[0] < LIGHT || chromaOf(groundLab) >= NEUTRAL) return groundColor.name;
  const motif = targets
    .map((target, index) => ({ target, index, count: sources[index]?.count ?? 0 }))
    .filter(({ index, target }) => index !== ground && !sameHex(target.hex, groundColor.hex))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .find(({ target }) => chromaOf(hexToLab(target.hex)) >= CHROMATIC);
  return motif ? motif.target.name : groundColor.name;
}
