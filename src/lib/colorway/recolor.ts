import { hexToRgb } from "../color";
import type { Hex } from "../types";
import { assertImageData, nearestIndex } from "./quantize";
import type { ImageDataLike } from "./types";

// Recoloring the print by a mapping (docs/BRANCH_AI_PLAN.md §4.2, line 110; the colorway
// cards of docs/mockups/Colorways.dc.html:48-61). Every pixel belongs to its nearest source
// color (RGB distance, as the quantizer groups them) and takes that color's target. "Colorways
// are recolors of your own print; the design doesn't change" (Colorways.dc.html:77): pixels
// keep their place and their alpha, only the color moves.
//
// Two modes. Flat (the default) paints each pixel its target exactly: right for indexed and
// quantized prints, where every pixel already is a source color. keepTexture shifts each
// pixel by its target's difference from its source instead, so a scanned print keeps its
// grain and brush marks.
//
// Fast enough for full-size prints: each distinct color is matched once (up to 65,536 of
// them; past that, colors are matched by 6-bit bins at the bin's center).

/** Distinct colors matched exactly before falling back to bins. */
const EXACT_CACHE = 65536;

export interface RecolorOptions {
  /** Keep the print's texture by shifting pixels rather than painting them flat. Default false. */
  keepTexture?: boolean;
}

/**
 * A new image with every pixel moved from its source color to that color's target. `sources`
 * and `targets` line up by index (one target per source, as in `colorways.palette`). Fully
 * transparent pixels are copied as they are. The input is never changed.
 */
export function recolor(
  image: ImageDataLike,
  sources: readonly { hex: Hex }[],
  targets: readonly { hex: Hex }[],
  { keepTexture = false }: RecolorOptions = {},
): ImageDataLike {
  assertImageData(image);
  if (sources.length !== targets.length) {
    throw new Error(`Each source color needs one target: ${sources.length} sources, ${targets.length} targets`);
  }
  const { width, height, data } = image;
  const out = new Uint8ClampedArray(data);
  if (sources.length === 0) return { width, height, data: out };

  const from = sources.flatMap((color) => hexToRgb(color.hex));
  const to = targets.flatMap((color) => hexToRgb(color.hex));

  const exact = new Map<number, number>();
  let bins: Int16Array | null = null;
  const sourceOf = (r: number, g: number, b: number): number => {
    const key = (r << 16) | (g << 8) | b;
    const known = exact.get(key);
    if (known !== undefined) return known;
    if (exact.size < EXACT_CACHE) {
      const j = nearestIndex(from, r, g, b);
      exact.set(key, j);
      return j;
    }
    if (!bins) bins = new Int16Array(1 << 18).fill(-1);
    const bin = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (bins[bin] < 0) bins[bin] = nearestIndex(from, (r & ~3) + 2, (g & ~3) + 2, (b & ~3) + 2);
    return bins[bin];
  };

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const j = sourceOf(r, g, b) * 3;
    if (keepTexture) {
      // Uint8ClampedArray clamps to 0–255.
      out[i] = r + to[j] - from[j];
      out[i + 1] = g + to[j + 1] - from[j + 1];
      out[i + 2] = b + to[j + 2] - from[j + 2];
    } else {
      out[i] = to[j];
      out[i + 1] = to[j + 1];
      out[i + 2] = to[j + 2];
    }
  }
  return { width, height, data: out };
}
