import type { Hex } from "./types";

// Color math for student colors: WCAG contrast, the Studio accent rule, garment-flat
// strokes, and the perceptual distances palette naming and the Swatchbook filters use (CIE
// L*a*b*, CIEDE2000). Student work carries the color, so these values come from data, not
// tokens.

type Rgb = [number, number, number];

/** CIE L*a*b* (D65): lightness 0–100, then the green–red and blue–yellow axes. */
export type Lab = [number, number, number];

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

/** The fixed dark ink (--night in tokens.css), which never flips with the theme. */
export const NIGHT: Hex = "#17181F";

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
  return contrastRatio(tileColor, WHITE) >= contrastRatio(tileColor, NIGHT) ? "light" : "dark";
}

/**
 * Text color for small text on a student color (Avatar initials): white if it reaches
 * 4.5:1, else night if that does, else black. Mid tones such as Faded denim fail with both
 * white (4.0:1) and night (4.4:1); black always passes where white fails.
 */
export function textOn(fill: string): Hex {
  if (contrastRatio(fill, WHITE) >= MIN_TEXT_CONTRAST) return WHITE;
  if (contrastRatio(fill, NIGHT) >= MIN_TEXT_CONTRAST) return NIGHT;
  return "#000000";
}

/**
 * Inline style that sets a project's Studio accent: the contrast-checked accent and its
 * white text together, so the pair stays readable in every theme scope (a dark scope would
 * otherwise pair it with dark on-accent text). The only way to set --accent inline.
 */
export function accentStyle(projectColor: string): Record<"--accent" | "--on-accent", string> {
  return { "--accent": accentFor(projectColor), "--on-accent": WHITE };
}

// ---------------------------------------------------------------------------------------
// Perceptual distance
// ---------------------------------------------------------------------------------------

/** sRGB hex → CIE L*a*b* (D65), for perceptual distances between palette colors. */
export function hexToLab(hex: Hex): Lab {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** C*ab, how colorful a Lab color is: 0 for a grey. */
export function chromaOf([, a, b]: Lab): number {
  return Math.hypot(a, b);
}

const RAD = Math.PI / 180;

/**
 * CIEDE2000 color difference (Sharma, Wu and Dalal 2005, with kL = kC = kH = 1): about 1 is
 * just noticeable, 2–3 a near match. Truer than CIE76 for blues and near-greys, so palette
 * naming uses it.
 */
export function ciede2000([l1, a1, b1]: Lab, [l2, a2, b2]: Lab): number {
  const c7 = ((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2) ** 7;
  const g = 0.5 * (1 - Math.sqrt(c7 / (c7 + 25 ** 7)));
  const ap1 = (1 + g) * a1;
  const ap2 = (1 + g) * a2;
  const cp1 = Math.hypot(ap1, b1);
  const cp2 = Math.hypot(ap2, b2);
  const hue = (b: number, a: number) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / RAD + 360) % 360);
  const hp1 = hue(b1, ap1);
  const hp2 = hue(b2, ap2);
  // A grey has no hue: the hue difference is then zero and the mean hue is the other's.
  const neutral = cp1 * cp2 === 0;
  let dhp = neutral ? 0 : hp2 - hp1;
  if (dhp > 180) dhp -= 360;
  else if (dhp < -180) dhp += 360;
  const dL = l2 - l1;
  const dC = cp2 - cp1;
  const dH = 2 * Math.sqrt(cp1 * cp2) * Math.sin((dhp / 2) * RAD);
  const lBar = (l1 + l2) / 2;
  const cBar = (cp1 + cp2) / 2;
  const hBar = neutral
    ? hp1 + hp2
    : Math.abs(hp1 - hp2) <= 180
      ? (hp1 + hp2) / 2
      : (hp1 + hp2 + (hp1 + hp2 < 360 ? 360 : -360)) / 2;
  const t =
    1 -
    0.17 * Math.cos((hBar - 30) * RAD) +
    0.24 * Math.cos(2 * hBar * RAD) +
    0.32 * Math.cos((3 * hBar + 6) * RAD) -
    0.2 * Math.cos((4 * hBar - 63) * RAD);
  const sL = 1 + (0.015 * (lBar - 50) ** 2) / Math.sqrt(20 + (lBar - 50) ** 2);
  const sC = 1 + 0.045 * cBar;
  const sH = 1 + 0.015 * cBar * t;
  const cBar7 = cBar ** 7;
  const rT = -2 * Math.sqrt(cBar7 / (cBar7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hBar - 275) / 25) ** 2)) * RAD);
  return Math.sqrt((dL / sL) ** 2 + (dC / sC) ** 2 + (dH / sH) ** 2 + rT * (dC / sC) * (dH / sH));
}
