import { chromaOf, ciede2000, hexToLab, type Lab } from "./color";
import type { Hex, PaletteColor } from "./types";

// Palette naming (docs/DATA_MODEL.md, "Palette naming"): a picture's quantized colors
// (palette-extract.ts, read in the browser by image-prep.ts) become 1–5 named colors, each
// named by its nearest color in a curated list of fashion and Indian textile names
// (CIEDE2000). The names are also the item's first tags. Pure, so the browser (before an
// upload), the server (naming the hexes the browser sent) and the tests run the same rules.

/**
 * The names a palette color can take, in paint-box order. Every color the mock data and the
 * mockups name keeps its name and hex here (src/lib/mock/colors.ts, Colorways.dc.html), which
 * is why a few pairs sit close (Rust and Rust thread, the off-whites); every other pair is
 * at least 7.5 apart (CIEDE2000). Renaming one later leaves the old name in stored palettes
 * and tags, so settle a name before it ships.
 */
export const PALETTE_NAMES = [
  // Reds and pinks
  { name: "Madder red", hex: "#8E3328" },
  { name: "Kumkum", hex: "#A12A2A" },
  { name: "Sindoor", hex: "#DB3E26" },
  { name: "Oxblood", hex: "#5B1F1E" },
  { name: "Wine", hex: "#5E1F35" },
  { name: "Terracotta", hex: "#B85C3E" },
  { name: "Coral", hex: "#E07058" },
  { name: "Rani pink", hex: "#C8247A" },
  { name: "Gulabi", hex: "#E39AAE" },
  { name: "Blush", hex: "#EBCBC3" },
  { name: "Onion pink", hex: "#C49A98" },
  { name: "Peach", hex: "#F0BE9C" },
  // Oranges and yellows
  { name: "Saffron", hex: "#E38B29" },
  { name: "Marigold", hex: "#EAA51E" },
  { name: "Turmeric", hex: "#C9A227" },
  { name: "Lemon", hex: "#EBDD5A" },
  { name: "Zari gold", hex: "#A88A3C" },
  { name: "Temple ochre", hex: "#7A5C10" },
  // Browns and earths
  { name: "Laterite", hex: "#B7793F" },
  { name: "Rust", hex: "#8E4A2A" },
  { name: "Rust thread", hex: "#9A4A26" },
  { name: "Camel", hex: "#BC9668" },
  { name: "Kattha", hex: "#6E3D2A" },
  { name: "Walnut", hex: "#5A4232" },
  { name: "Espresso", hex: "#3A2A22" },
  { name: "Khaki", hex: "#A3956A" },
  { name: "Taupe", hex: "#857868" },
  { name: "Wet stone", hex: "#5A5046" },
  { name: "Sand", hex: "#D9C3A0" },
  { name: "Kora", hex: "#D2B48C" },
  // Greens
  { name: "Olive", hex: "#5E5E2A" },
  { name: "Mehendi", hex: "#87873A" },
  { name: "Moss", hex: "#2F3B2C" },
  { name: "Bottle green", hex: "#1E4D3A" },
  { name: "Emerald", hex: "#1F7A57" },
  { name: "Parrot green", hex: "#63A83C" },
  { name: "Sage", hex: "#9DAE8A" },
  { name: "Pista", hex: "#C6D49B" },
  { name: "Mint", hex: "#BFE0CF" },
  { name: "Teal", hex: "#1E6E6E" },
  // Blues
  { name: "Peacock blue", hex: "#1B6C8C" },
  { name: "Turquoise", hex: "#3AAFA9" },
  { name: "Aqua", hex: "#79D4D8" },
  { name: "Cerulean", hex: "#2F7DC4" },
  { name: "Sky blue", hex: "#86B5DA" },
  { name: "Powder blue", hex: "#BFD0E3" },
  { name: "Cobalt", hex: "#2D52B5" },
  { name: "Indigo", hex: "#2E3A87" },
  { name: "Deep indigo", hex: "#1F2754" },
  { name: "Denim", hex: "#3D4F6B" },
  { name: "Faded denim", hex: "#6C7FA8" },
  // Purples
  { name: "Lavender", hex: "#B6A8D4" },
  { name: "Lilac", hex: "#9F7CB5" },
  { name: "Mauve", hex: "#8F6A80" },
  { name: "Jamun", hex: "#5E2E62" },
  { name: "Aubergine", hex: "#3E2236" },
  // Neutrals, dark to light
  { name: "Kohl", hex: "#1C1C1F" },
  { name: "Charcoal", hex: "#3B3F43" },
  { name: "Monsoon grey", hex: "#6F7479" },
  { name: "Ash grey", hex: "#A5A7A4" },
  { name: "Silver", hex: "#C9CBCA" },
  { name: "Raw khadi", hex: "#E6DCC8" },
  { name: "Unbleached", hex: "#E8E4D8" },
  { name: "Rice white", hex: "#EFE9DA" },
  { name: "Ivory", hex: "#F4EFE3" },
  { name: "Chalk white", hex: "#F6F6F3" },
] as const satisfies readonly PaletteColor[];

export type PaletteName = (typeof PALETTE_NAMES)[number]["name"];

/** A quantized color of a picture and how many sampled pixels it stands for. */
export interface ExtractedColor {
  hex: Hex;
  population: number;
}

/** The most colors a palette keeps (DATA_MODEL: 1–5). */
export const MAX_PALETTE = 5;
/** A color under this share of the picture is a speck, unless there is room left (ACCENT_SHARE). */
const MIN_SHARE = 0.02;
/** With room left, a chromatic color down to this share still counts: a red thread on khadi. */
const ACCENT_SHARE = 0.005;
/** Chosen colors closer than this (CIEDE2000) read as one color; the smaller group is left out. */
const MIN_APART = 6;
/** At most this many greys, blacks and off-whites, so a grey photo still shows its accents. */
const MAX_NEUTRALS = 3;
/** C*ab under this is a neutral: greys, off-whites, charcoal (the Swatchbook filter row draws the same line). */
export const NEUTRAL_CHROMA = 12;

const HEX = /^#[0-9A-F]{6}$/i;

const REFERENCE = PALETTE_NAMES.map((color) => ({ ...color, lab: hexToLab(color.hex) }));
const BY_NAME = new Map<string, Hex>(PALETTE_NAMES.map((color) => [color.name, color.hex]));

/** The curated color nearest this one (CIEDE2000), and how far it is. */
export function nearestName(hex: Hex): { name: PaletteName; hex: Hex; distance: number } {
  const lab = hexToLab(hex);
  let best = REFERENCE[0];
  let bestDistance = Infinity;
  for (const color of REFERENCE) {
    const distance = ciede2000(lab, color.lab);
    if (distance < bestDistance) {
      best = color;
      bestDistance = distance;
    }
  }
  return { name: best.name, hex: best.hex, distance: bestDistance };
}

/** The curated hex for a palette name, or null for a name not in the list. */
export function referenceHex(name: string): Hex | null {
  return BY_NAME.get(name) ?? null;
}

interface Group {
  name: PaletteName;
  /** The group's most used extracted color: the hex that is stored, the picture's own color. */
  hex: Hex;
  lab: Lab;
  top: number;
  population: number;
  share: number;
  neutral: boolean;
}

/**
 * A picture's named palette from its quantized colors: colors that share a name join one
 * group (their populations add up, the most used one keeps its hex); groups are taken most
 * used first while they cover at least 2% of the picture, skipping one that reads the same as
 * a chosen color and a fourth neutral; leftover room goes to chromatic colors down to 0.5%.
 * Most used first, so palette[0] is the picture's main color (its tile and loading fill).
 * 1–5 colors; [] when nothing was extracted. Never invents a color.
 */
export function namePalette(colors: readonly ExtractedColor[]): PaletteColor[] {
  const real = colors.filter((color) => color.population > 0 && HEX.test(color.hex));
  const total = real.reduce((sum, color) => sum + color.population, 0);
  if (total === 0) return [];

  const groups = new Map<string, Group>();
  for (const color of real) {
    const hex = color.hex.toUpperCase();
    const { name } = nearestName(hex);
    const group = groups.get(name);
    if (!group) {
      groups.set(name, {
        name,
        hex,
        lab: hexToLab(hex),
        top: color.population,
        population: color.population,
        share: 0,
        neutral: false,
      });
    } else {
      group.population += color.population;
      if (color.population > group.top) {
        group.top = color.population;
        group.hex = hex;
        group.lab = hexToLab(hex);
      }
    }
  }
  const ranked = [...groups.values()]
    .map((group) => ({ ...group, share: group.population / total, neutral: chromaOf(group.lab) < NEUTRAL_CHROMA }))
    .sort((a, b) => b.population - a.population || a.name.localeCompare(b.name));

  const picked: Group[] = [];
  const fits = (group: Group) =>
    picked.length < MAX_PALETTE &&
    !picked.includes(group) &&
    picked.every((chosen) => ciede2000(chosen.lab, group.lab) >= MIN_APART) &&
    (!group.neutral || picked.filter((chosen) => chosen.neutral).length < MAX_NEUTRALS);
  for (const group of ranked) if (group.share >= MIN_SHARE && fits(group)) picked.push(group);
  for (const group of ranked) if (!group.neutral && group.share >= ACCENT_SHARE && fits(group)) picked.push(group);

  return picked.sort((a, b) => b.population - a.population).map(({ name, hex }) => ({ name, hex }));
}

/**
 * What the server stores from the hexes a browser sent (uploadImage, saveItemPalettes): each
 * named by its nearest curated color, a name used once, at most five, in the order sent. A hex
 * namePalette chose keeps its name here (it was named the same way), so the server never has
 * to trust a name from the browser. Malformed hexes are skipped.
 */
export function paletteFromHexes(hexes: readonly string[]): PaletteColor[] {
  const palette: PaletteColor[] = [];
  for (const raw of hexes) {
    if (!HEX.test(raw)) continue;
    const hex = raw.toUpperCase();
    const { name } = nearestName(hex);
    if (!palette.some((color) => color.name === name)) palette.push({ name, hex });
    if (palette.length === MAX_PALETTE) break;
  }
  return palette;
}

/**
 * An item's tags with its palette names first (DATA_MODEL: "Names also become the item's
 * first tags"), each tag once. Names of the palette it replaces (`previous`) are dropped, so a
 * new palette never leaves old color tags behind; the student's own tags keep their order.
 */
export function withPaletteTags(
  tags: readonly string[],
  palette: readonly PaletteColor[],
  previous: readonly PaletteColor[] = [],
): string[] {
  const stale = new Set(previous.map((color) => color.name));
  return [...new Set([...palette.map((color) => color.name), ...tags.filter((tag) => !stale.has(tag))])];
}

/**
 * The palette pulled from pictures (their stored palettes): colors by name, the most used
 * names first (counting where each sits in a picture's palette, most used first), each name
 * once with the hex it has where it is most used, at most MAX_PALETTE. [] when no picture has
 * colors yet. A project's mood board pictures give its palette this way (lockPaletteFromStage).
 */
export function palettePulledFrom(items: readonly { palette: readonly PaletteColor[] }[]): PaletteColor[] {
  const names = new Map<string, { hex: Hex; weight: number; best: number; first: number }>();
  let order = 0;
  for (const item of items) {
    item.palette.forEach((color, index) => {
      const weight = MAX_PALETTE - Math.min(index, MAX_PALETTE - 1);
      const known = names.get(color.name);
      if (!known) names.set(color.name, { hex: color.hex, weight, best: weight, first: order++ });
      else {
        known.weight += weight;
        if (weight > known.best) Object.assign(known, { hex: color.hex, best: weight });
      }
    });
  }
  return [...names.entries()]
    .sort(([, a], [, b]) => b.weight - a.weight || a.first - b.first)
    .slice(0, MAX_PALETTE)
    .map(([name, { hex }]) => ({ name, hex }));
}
