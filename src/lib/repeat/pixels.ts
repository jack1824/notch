import { hexToRgb } from "../color";
import type { Hex } from "../types";
import type { ImageDataLike } from "./types";

// Pixel helpers shared by the edge check (edges.ts), the tile file check (tile.ts) and the
// screen-print color count (src/lib/preflight/colors.ts): reading RGBA pixels from an
// ImageData-like object, compositing transparent pixels over the tile's background, and
// CIE L*a*b* with the CIE76 difference the plan's edge rule is written in
// (docs/BRANCH_AI_PLAN.md §6.1, "deltaE 6"). The Lab constants match hexToLab in
// src/lib/swatchbook.ts, so a difference means the same thing everywhere in the app.

export type Rgb = [number, number, number];
export type Lab = [number, number, number];

/**
 * Throws a RangeError unless the image has a positive whole-number size and enough bytes
 * (width x height x 4). Every pixel function calls it first, so a bad decode fails loudly
 * instead of reading undefined pixels.
 */
export function assertImage(image: ImageDataLike): void {
  const { width, height, data } = image;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`The image has no pixels (${width} x ${height}).`);
  }
  if (data.length < width * height * 4) {
    throw new RangeError(
      `The image data is too short: ${data.length} bytes for ${width} x ${height} RGBA pixels.`,
    );
  }
}

/**
 * The color of pixel (x, y) as sRGB 0–255, with its alpha composited over `background`
 * (what shows through a transparent pixel on the printed tile).
 */
export function pixelRgb(image: ImageDataLike, x: number, y: number, background: Rgb): Rgb {
  const i = (y * image.width + x) * 4;
  const { data } = image;
  const a = data[i + 3] / 255;
  if (a >= 1) return [data[i], data[i + 1], data[i + 2]];
  return [
    data[i] * a + background[0] * (1 - a),
    data[i + 1] * a + background[1] * (1 - a),
    data[i + 2] * a + background[2] * (1 - a),
  ];
}

/** Alpha of pixel (x, y), 0–255. */
export function pixelAlpha(image: ImageDataLike, x: number, y: number): number {
  return image.data[(y * image.width + x) * 4 + 3];
}

/**
 * The repeat's background as RGB: "#E6DCC8" → [230, 220, 200], "#fff" → [255, 255, 255].
 * Missing or unreadable values give white, like unprinted cloth, so a bad stored color
 * never stops the edge check (student colors are validated where they are saved).
 */
export function backgroundRgb(hex: Hex | undefined): Rgb {
  const value = (hex ?? "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(value)) return hexToRgb([...value].map((digit) => digit + digit).join(""));
  if (/^[0-9a-f]{6}$/i.test(value)) return hexToRgb(value);
  return [255, 255, 255];
}

// sRGB → linear, as a lookup table for whole channel values and computed for fractional ones
// (composited or averaged pixels).
const LINEAR = Array.from({ length: 256 }, (_, v) => linearize(v));

function linearize(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toLinear(channel: number): number {
  return Number.isInteger(channel) && channel >= 0 && channel <= 255 ? LINEAR[channel] : linearize(channel);
}

const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** sRGB (0–255 per channel) → CIE L*a*b* (D65). */
export function rgbToLab([red, green, blue]: Rgb): Lab {
  const r = toLinear(red);
  const g = toLinear(green);
  const b = toLinear(blue);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * CIE76 color difference. About 2.3 is one just-noticeable difference (Sharma, "Digital
 * Color Imaging Handbook", 2003); above 10 two colors read as different at a glance.
 */
export function deltaE76(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** [142, 51, 40] → "#8E3328" (rounded, clamped). */
export function rgbHex(rgb: Rgb): Hex {
  return `#${rgb
    .map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}
