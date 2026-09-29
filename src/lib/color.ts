import type { Hex } from "./types";

// Color math for student colors: WCAG contrast, the Studio accent rule and garment-flat
// strokes. Student work carries the color, so these values come from data, not tokens.

type Rgb = [number, number, number];

/** "#8E3328", "#8e3328" or "8E3328" → [142, 51, 40] */
export function hexToRgb(hex: string): Rgb {
  const value = hex.replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`Expected a 6-digit hex color, got "${hex}"`);
  }
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
}

/** [142, 51, 40] → "#8E3328" */
export function rgbToHex(rgb: Rgb): Hex {
  return `#${rgb
    .map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** WCAG 2.x relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colors, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export const WHITE: Hex = "#FFFFFF";

/** Text contrast floor (CLAUDE.md, design rules). */
export const MIN_TEXT_CONTRAST = 4.5;

/**
 * The Studio accent for a project color (docs/DESIGN_SYSTEM.md, "Studio accent"): the
 * color itself when white text on it reaches 4.5:1, otherwise darkened in 15 percent steps
 * (each step multiplies R, G and B by 0.85) until it does.
 */
export function accentFor(projectColor: string): Hex {
  let rgb = hexToRgb(projectColor);
  let hex = rgbToHex(rgb);
  while (contrastRatio(hex, WHITE) < MIN_TEXT_CONTRAST) {
    rgb = rgb.map((channel) => channel * 0.85) as Rgb;
    hex = rgbToHex(rgb);
  }
  return hex;
}

/**
 * Stroke for a garment flat drawn on a tile of this color, as in the homepage mockup:
 * light (white at 85%) on dark tiles, dark (ink at 80%) on light ones such as Turmeric.
 */
export function strokeOn(tileColor: string): "light" | "dark" {
  return contrastRatio(tileColor, WHITE) >= contrastRatio(tileColor, "#17181F") ? "light" : "dark";
}
