// Readies a depth map for displacement. The plane the photo is drawn on is one continuous
// surface, so where the garment meets the wall it stretches from the near depth to the far
// one. Two passes keep that seam off the garment and soft:
//
// 1. Grow the near parts a few pixels (a max filter), so the stretch lands on the wall just
//    outside the garment's edge rather than on its edge.
// 2. Blur, so the step between near and far becomes a slope the camera can pass over
//    without the photo tearing.
//
// Both are separable passes over a single-channel 8-bit map (lighter is closer), and the
// radii follow the map's size so a smaller map gets the same look.

/** Each pixel becomes the largest value within `radius` along one axis. */
function maxPass(src: Uint8Array, width: number, height: number, radius: number, horizontal: boolean): Uint8Array {
  const out = new Uint8Array(src.length);
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const step = horizontal ? 1 : width;
  for (let line = 0; line < lines; line++) {
    const base = horizontal ? line * width : line;
    for (let i = 0; i < length; i++) {
      let max = 0;
      const from = Math.max(0, i - radius);
      const to = Math.min(length - 1, i + radius);
      for (let j = from; j <= to; j++) {
        const value = src[base + j * step];
        if (value > max) max = value;
      }
      out[base + i * step] = max;
    }
  }
  return out;
}

/** A running-sum box blur along one axis, with the edge pixels repeated past the ends. */
function boxPass(src: Uint8Array, width: number, height: number, radius: number, horizontal: boolean): Uint8Array {
  const out = new Uint8Array(src.length);
  const lines = horizontal ? height : width;
  const length = horizontal ? width : height;
  const step = horizontal ? 1 : width;
  const size = 2 * radius + 1;
  const at = (base: number, i: number) => src[base + Math.min(length - 1, Math.max(0, i)) * step];
  for (let line = 0; line < lines; line++) {
    const base = horizontal ? line * width : line;
    let sum = 0;
    for (let j = -radius; j <= radius; j++) sum += at(base, j);
    for (let i = 0; i < length; i++) {
      out[base + i * step] = Math.round(sum / size);
      sum += at(base, i + radius + 1) - at(base, i - radius);
    }
  }
  return out;
}

export interface SmoothOptions {
  /** How far the near parts grow, in px. */
  grow: number;
  /** The blur's radius, in px; it runs twice, close to a Gaussian. */
  blur: number;
}

/** The radii for a map of this size: 3px of growth and a 4px blur at 768px. */
export function smoothingFor(width: number, height: number): SmoothOptions {
  const longest = Math.max(width, height);
  return { grow: Math.max(1, Math.round(longest / 256)), blur: Math.max(1, Math.round(longest / 192)) };
}

/** The depth map grown and blurred, as a new array; the input is left as it was. */
export function smoothDepth(depth: Uint8Array, width: number, height: number, options: SmoothOptions): Uint8Array {
  if (depth.length !== width * height) throw new Error("The depth map's size does not match its data");
  let map = depth;
  if (options.grow > 0) {
    map = maxPass(map, width, height, options.grow, true);
    map = maxPass(map, width, height, options.grow, false);
  }
  if (options.blur > 0) {
    for (let pass = 0; pass < 2; pass++) {
      map = boxPass(map, width, height, options.blur, true);
      map = boxPass(map, width, height, options.blur, false);
    }
  }
  return map === depth ? depth.slice() : map;
}
