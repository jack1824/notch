import { Vibrant } from "node-vibrant/browser";
import type { ExtractedColor } from "./palette";

// The colors in a picture's pixels: node-vibrant's quantizer (MMCQ, 64 boxes) over pixels the
// caller has already decoded and downscaled (image-prep.ts draws a 128 px copy on a canvas).
// node-vibrant's own browser loader draws the full-size picture into a canvas on the page,
// so this hands it the pixels through a small ImageClass instead: no DOM here, which keeps
// it testable with synthetic pixels in node. Import "node-vibrant/browser", never the
// package root (it throws on import).
//
// The quantized colors, not node-vibrant's Vibrant/Muted role swatches: the roles can be
// made up (population 0, a color the picture does not have) and miss a picture's main
// colors (docs/DATA_MODEL.md, "Palette naming"). palette.ts names them.

/** RGBA pixels, as a canvas's getImageData gives them. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

type ImageClass = Parameters<ReturnType<typeof Vibrant.from>["useImageClass"]>[0];
type VibrantImage = InstanceType<ImageClass>;
type VibrantSource = Parameters<typeof Vibrant.from>[0];

/** node-vibrant's Image over pixels that are already decoded and small. */
class PixelImage implements VibrantImage {
  private pixels: Pixels | null = null;

  async load(source: VibrantSource): Promise<this> {
    this.pixels = source as unknown as Pixels;
    return this;
  }

  private get loaded(): Pixels {
    if (!this.pixels) throw new Error("No pixels loaded");
    return this.pixels;
  }

  clear(): void {}
  update(): void {}
  resize(): void {}
  remove(): void {}
  /** Already small: the caller downscales before handing the pixels over. */
  scaleDown(): void {}

  getWidth(): number {
    return this.loaded.width;
  }

  getHeight(): number {
    return this.loaded.height;
  }

  getPixelCount(): number {
    return this.loaded.width * this.loaded.height;
  }

  getImageData() {
    return this.loaded;
  }
}

/**
 * Every color the quantizer finds in the pixels, most used first, with how many pixels each
 * stands for. Transparent pixels and pure white are left out (node-vibrant's default filter),
 * so an all-white or empty picture gives [].
 */
export async function extractColors(pixels: Pixels): Promise<ExtractedColor[]> {
  const vibrant = Vibrant.from(pixels as unknown as VibrantSource)
    .useImageClass(PixelImage)
    .build();
  await vibrant.getPalette();
  // node-vibrant 4.0.4's core typings import "./pipeline.js", which is not shipped, so
  // `result` types as any: name the two fields used (palette-extract.test.ts guards them).
  const swatches: readonly { hex: string; population: number }[] = vibrant.result?.colors ?? [];
  return swatches
    .filter((swatch) => swatch.population > 0)
    .map((swatch) => ({ hex: swatch.hex.toUpperCase(), population: swatch.population }))
    .sort((a, b) => b.population - a.population);
}
