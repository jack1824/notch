import type { ImageDataLike } from "./types";

// Synthetic tiles for the repeat and preflight tests (not used by the app). Each lattice
// tile samples a smooth pattern that repeats exactly under one layout, so the edge check has
// a known right answer: a half-drop tile continues itself across its left-right seam only
// when the next column drops by half a tile.

export type Pixel = readonly [number, number, number] | readonly [number, number, number, number];

/** An RGBA image from a function of the pixel position. */
export function makeImage(width: number, height: number, pixel: (x: number, y: number) => Pixel): ImageDataLike {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a = 255] = pixel(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  return { width, height, data };
}

/** A flat tile. */
export function flatImage(width: number, height: number, rgb: Pixel): ImageDataLike {
  return makeImage(width, height, () => rgb);
}

/** "#E6DCC8" → [230, 220, 200]. */
export function rgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)) as [number, number, number];
}

/**
 * A smooth pattern of (u, v), periodic with period 1 in both: three waves in three channels,
 * so a half-period slip shows in every channel.
 */
function wave(u: number, v: number): Pixel {
  const t = 2 * Math.PI;
  return [
    128 + 90 * Math.sin(t * u),
    128 + 90 * Math.cos(t * v),
    128 + 60 * Math.sin(t * (u + v)),
  ];
}

/**
 * A tile that repeats seamlessly under a drop (fraction of the height per column) or a step
 * (fraction of the width per row): the pattern is periodic on the layout's lattice. drop =
 * step = 0 is a straight tile.
 */
export function latticeTile(width: number, height: number, { drop = 0, step = 0 }: { drop?: number; step?: number }): ImageDataLike {
  return makeImage(width, height, (x, y) => {
    const X = (x + 0.5) / width;
    const Y = (y + 0.5) / height;
    return wave(X - step * Y, Y - drop * X);
  });
}

/** A seeded pseudo-random generator (mulberry32), so noise tests are repeatable. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Independent noise around a base color: a textured scan with no seams anywhere. */
export function noiseTile(width: number, height: number, base: [number, number, number], amplitude: number, seed = 1): ImageDataLike {
  const random = seeded(seed);
  return makeImage(width, height, () => {
    const n = (random() * 2 - 1) * amplitude;
    return [base[0] + n, base[1] + n, base[2] + n];
  });
}

/** `copiesX` x `copiesY` copies of an image side by side: a preview saved instead of the tile. */
export function tiled(image: ImageDataLike, copiesX: number, copiesY: number): ImageDataLike {
  const { width, height, data } = image;
  return makeImage(width * copiesX, height * copiesY, (x, y) => {
    const i = ((y % height) * width + (x % width)) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  });
}
