import type { AdFormat } from "../types";

// The text over the motion ad (MotionAd.dc.html:50-56): the student's text in serif with
// their name under it, bottom left, and the small "Made with Notch" credit top right. It is
// drawn into the video, so it is laid out here in the output's pixels from the mockup's
// 300px-wide frame, as the CSS preview (MotionPreview) sets it:
//
// - 9:16: a 200px column 20px in from the left and 28px up from the bottom. The title is
//   set as large as fits in two lines (34, 28, then 22px), line height 1; the name is 12px,
//   4px under it. The credit is 11px, 12px in from the top and right.
// - Square: the same, on the square's own edges; the title stays one line at 34 or 28 and
//   may take two at 22 (no taller than 44px, so it never reaches the garment).
//
// The text takes light or dark ink from the photo under it, whichever reads better, since a
// real photo can be anything from a black backdrop to a white wall. Ink chosen by the
// average is not enough over a busy fabric (sequins, a print): the bright or dark spots under
// a line are checked too, and a line that would break up over them gets a backing, a tight
// halo under the large title and a small solid plate under the name and the credit, so every
// line holds its contrast (3:1 for the large title, 4.5:1 for the rest).

/** The mockup's frame width; every size below is in its pixels. */
export const COMPOSITION_WIDTH = 300;

const TITLE_SIZES = [34, 28, 22] as const;
const TEXT_LEFT = 20;
const TEXT_COLUMN = 200;
const TEXT_BOTTOM = 28;
const TEXT_GAP = 4;
const SUBTITLE_SIZE = 12;
/** "line-height: normal" for Hanken Grotesk. */
const SUBTITLE_LINE = 1.3;
const CREDIT_SIZE = 11;
const CREDIT_INSET = 12;
/** The square's tallest title (MotionPreview's SQUARE_TITLE_MAX). */
const SQUARE_TITLE_MAX = 44;

export const CREDIT_TEXT = "Made with Notch";

export type OverlayFont = "serif" | "sans";

/** Measures `text` at `size` px in a font, in px. */
export type Measure = (text: string, size: number, font: OverlayFont) => number;

/** Lines of text that fit `maxWidth`, breaking between words, and inside a word too long for a line. */
export function wrapText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // A word wider than the line breaks where it must (CSS wrap-break-word).
    let rest = word;
    while (measure(rest) > maxWidth && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut--;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

/** One line of text to draw: its top-left corner (top-right for right-aligned) in output px. */
export interface OverlayLine {
  role: "title" | "subtitle" | "credit";
  text: string;
  font: OverlayFont;
  /** px */
  size: number;
  x: number;
  /** The top of the line's em box. */
  top: number;
  /** Its measured width, px. */
  width: number;
  align: "left" | "right";
}

/** A box in the frame, 0 to 1 across and down. */
export interface FrameRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OverlayLayout {
  lines: OverlayLine[];
  /** Where the title and name sit, for choosing their ink. Null without them. */
  textRect: FrameRect | null;
  /** Where the credit sits. Null without it. */
  creditRect: FrameRect | null;
}

export interface OverlayInput {
  title: string;
  subtitle: string;
  credit: boolean;
  format: AdFormat;
}

/** The title's size and lines: the largest size that fits, else the smallest, cut to fit. */
export function fitTitle(
  title: string,
  square: boolean,
  columnWidth: number,
  scale: number,
  measure: Measure,
): { size: number; lines: string[] } {
  const text = title.trim();
  if (!text) return { size: TITLE_SIZES[0] * scale, lines: [] };
  for (const size of TITLE_SIZES) {
    const lines = wrapText(text, columnWidth, (part) => measure(part, size * scale, "serif"));
    const fits = square ? lines.length * size <= SQUARE_TITLE_MAX : lines.length <= 2;
    if (fits) return { size: size * scale, lines };
  }
  const smallest = TITLE_SIZES[TITLE_SIZES.length - 1];
  const lines = wrapText(text, columnWidth, (part) => measure(part, smallest * scale, "serif"));
  const kept = lines.slice(0, 2);
  // Forty characters nearly always fit; anything longer ends in an ellipsis.
  if (lines.length > 2) {
    let last = `${kept[1]}…`;
    while (last.length > 1 && measure(last, smallest * scale, "serif") > columnWidth) last = `${last.slice(0, -2)}…`;
    kept[1] = last;
  }
  return { size: smallest * scale, lines: kept };
}

/** The overlay for a frame `width` x `height` px. */
export function overlayLayout(input: OverlayInput, width: number, height: number, measure: Measure): OverlayLayout {
  const k = width / COMPOSITION_WIDTH;
  const square = input.format === "square";
  const lines: OverlayLine[] = [];
  const left = TEXT_LEFT * k;
  const column = TEXT_COLUMN * k;

  const title = fitTitle(input.title, square, column, k, measure);
  const subtitle = input.subtitle.trim();
  const subtitleLine = SUBTITLE_SIZE * SUBTITLE_LINE * k;
  const titleHeight = title.lines.length * title.size;
  const blockHeight = titleHeight + (subtitle ? (titleHeight > 0 ? TEXT_GAP * k : 0) + subtitleLine : 0);
  const bottom = height - TEXT_BOTTOM * k;
  let top = bottom - blockHeight;
  const textTop = top;

  for (const line of title.lines) {
    const width = measure(line, title.size, "serif");
    lines.push({ role: "title", text: line, font: "serif", size: title.size, x: left, top, width, align: "left" });
    top += title.size;
  }
  if (subtitle) {
    if (title.lines.length > 0) top += TEXT_GAP * k;
    // Centered in its taller line, as CSS does with line-height: normal.
    const size = SUBTITLE_SIZE * k;
    const width = measure(subtitle, size, "sans");
    lines.push({ role: "subtitle", text: subtitle, font: "sans", size, x: left, top: top + (subtitleLine - size) / 2, width, align: "left" });
  }

  let creditRect: FrameRect | null = null;
  if (input.credit) {
    const size = CREDIT_SIZE * k;
    const inset = CREDIT_INSET * k;
    const right = width - inset;
    const creditWidth = measure(CREDIT_TEXT, size, "sans");
    lines.push({ role: "credit", text: CREDIT_TEXT, font: "sans", size, x: right, top: inset, width: creditWidth, align: "right" });
    creditRect = {
      x0: (right - creditWidth) / width,
      y0: inset / height,
      x1: right / width,
      y1: (inset + size * SUBTITLE_LINE) / height,
    };
  }

  const textRect: FrameRect | null =
    blockHeight > 0 ? { x0: left / width, y0: textTop / height, x1: (left + column) / width, y1: bottom / height } : null;

  return { lines, textRect, creditRect };
}

// ---------------------------------------------------------------------------------------
// Ink
// ---------------------------------------------------------------------------------------

export type OverlayTone = "light" | "dark";

/**
 * The mockup's light ink (MotionAd.dc.html:50-54) and a dark ink for light photos. The
 * credit stays a little quieter than the text.
 */
export const OVERLAY_INK: Record<OverlayTone, { title: string; subtitle: string; credit: string }> = {
  light: { title: "#F4EDE4", subtitle: "#E9D9C8", credit: "rgba(255, 255, 255, 0.8)" },
  dark: { title: "#17181F", subtitle: "#2A2B33", credit: "rgba(23, 24, 31, 0.78)" },
};

/** Relative luminance of the light and dark title inks. */
const LIGHT_INK_LUMINANCE = 0.853;
const DARK_INK_LUMINANCE = 0.0092;

/** The ink with the better contrast on a background of this relative luminance (0 to 1). */
export function toneFor(luminance: number): OverlayTone {
  const light = (LIGHT_INK_LUMINANCE + 0.05) / (luminance + 0.05);
  const dark = (luminance + 0.05) / (DARK_INK_LUMINANCE + 0.05);
  return light >= dark ? "light" : "dark";
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** The relative luminance of an sRGB color, 0 to 255 a channel. */
export function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** The contrast ratio of two relative luminances (WCAG), 1 to 21. */
export function contrastRatio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The photo under a part of the frame: its typical luminance (the median, what most of the
 * area is, so a black dress with bright sequins still reads as dark) and its dark and bright
 * spots.
 */
export interface LuminanceStats {
  median: number;
  /** The 10th percentile: the dark spots. */
  low: number;
  /** The 90th percentile: the bright spots (a sequin, a highlight). */
  high: number;
}

/** What an empty box reads as: mid grey. */
const MID_GREY: LuminanceStats = { median: 0.18, low: 0.18, high: 0.18 };

/** The share of pixels at each end that counts as a spot: a tenth of the area under a line. */
const SPOT_SHARE = 0.1;

/**
 * The relative luminance under a box of an RGBA image (`rect` from 0 to 1, clamped to the
 * image): its median and the luminance its darkest and brightest tenth reach.
 */
export function regionStats(rgba: ArrayLike<number>, width: number, height: number, rect: FrameRect): LuminanceStats {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  const x0 = Math.floor(clamp(Math.min(rect.x0, rect.x1)) * width);
  const x1 = Math.ceil(clamp(Math.max(rect.x0, rect.x1)) * width);
  const y0 = Math.floor(clamp(Math.min(rect.y0, rect.y1)) * height);
  const y1 = Math.ceil(clamp(Math.max(rect.y0, rect.y1)) * height);
  const values: number[] = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      values.push(relativeLuminance(rgba[i], rgba[i + 1], rgba[i + 2]));
    }
  }
  if (values.length === 0) return MID_GREY;
  values.sort((a, b) => a - b);
  const at = (share: number) => values[Math.min(values.length - 1, Math.floor(share * values.length))];
  return { median: at(0.5), low: at(SPOT_SHARE), high: at(1 - SPOT_SHARE) };
}

/** A box grown by `margin` (a share of the frame) on every side: the camera moves the photo under the text a little. */
export function padRect(rect: FrameRect, margin: number): FrameRect {
  return { x0: rect.x0 - margin, y0: rect.y0 - margin, x1: rect.x1 + margin, y1: rect.y1 + margin };
}

/** Where a line's em box sits in a frame `width` x `height` px, 0 to 1. */
export function lineRect(line: OverlayLine, width: number, height: number): FrameRect {
  const left = line.align === "right" ? line.x - line.width : line.x;
  return { x0: left / width, y0: line.top / height, x1: (left + line.width) / width, y1: (line.top + line.size) / height };
}

type LineRole = OverlayLine["role"];

/** The contrast each line must hold: 3:1 for the large title, 4.5:1 for the small lines (WCAG 1.4.3). */
export const MIN_CONTRAST: Record<LineRole, number> = { title: 3, subtitle: 4.5, credit: 4.5 };

function hexLuminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  return relativeLuminance((value >> 16) & 255, (value >> 8) & 255, value & 255);
}

/** Each ink's relative luminance. The credit's ink is translucent, so it counts as the name's, its nearest solid ink. */
const INK_LUMINANCE: Record<OverlayTone, Record<LineRole, number>> = {
  light: {
    title: hexLuminance(OVERLAY_INK.light.title),
    subtitle: hexLuminance(OVERLAY_INK.light.subtitle),
    credit: hexLuminance(OVERLAY_INK.light.subtitle),
  },
  dark: {
    title: hexLuminance(OVERLAY_INK.dark.title),
    subtitle: hexLuminance(OVERLAY_INK.dark.subtitle),
    credit: hexLuminance(OVERLAY_INK.dark.subtitle),
  },
};

/** How a line is drawn over the photo: plain (with its soft shadow under light ink), on a halo, or on a plate. */
export type OverlayBacking = "none" | "halo" | "plate";

/**
 * The backing a line needs in its block's ink: none when the ink holds its contrast even
 * over the spots under it (the bright ones under light ink, the dark ones under dark ink);
 * else a halo for the large title and a plate for the small lines.
 */
export function backingFor(role: LineRole, tone: OverlayTone, stats: LuminanceStats): OverlayBacking {
  const spots = tone === "light" ? stats.high : stats.low;
  if (contrastRatio(INK_LUMINANCE[tone][role], spots) >= MIN_CONTRAST[role]) return "none";
  return role === "title" ? "halo" : "plate";
}

/**
 * The plate under a small line: night under light ink, paper under dark ink, opaque enough
 * that the line keeps 4.5:1 over a white or a black spot (overlay.test.ts checks both).
 */
export const PLATE: Record<OverlayTone, { rgb: readonly [number, number, number]; alpha: number }> = {
  light: { rgb: [23, 24, 31], alpha: 0.72 },
  dark: { rgb: [244, 237, 228], alpha: 0.8 },
};

/** The plate's box around a line, in output px: a little padding round its em box. */
export function plateRect(line: OverlayLine): { x: number; y: number; width: number; height: number } {
  const padX = line.size * 0.45;
  const padY = line.size * 0.28;
  const left = line.align === "right" ? line.x - line.width : line.x;
  return { x: left - padX, y: line.top - padY, width: line.width + 2 * padX, height: line.size + 2 * padY };
}
