import type { PaletteColor } from "@/lib/types";

// The colors a project can wear (docs/SCREENS.md §6): "New project" offers these eight, and
// "Project details" offers the project's own palette first, then these, each hex once, and a
// custom hex. The color becomes the Studio accent while the project is open.

export interface ProjectColorOption {
  name: string;
  hex: string;
}

export const PROJECT_COLORS: readonly ProjectColorOption[] = [
  { name: "Madder red", hex: "#8E3328" },
  { name: "Indigo", hex: "#2E3A87" },
  { name: "Moss", hex: "#2F3B2C" },
  { name: "Temple ochre", hex: "#7A5C10" },
  { name: "Denim", hex: "#3D4F6B" },
  { name: "Laterite", hex: "#B7793F" },
  { name: "Charcoal", hex: "#3B3F43" },
  { name: "Kumkum", hex: "#A12A2A" },
];

/**
 * The color "New project" starts on: one of the eight at random, preferring those the student's
 * other projects do not wear yet, so each project gets a look of its own (any of the eight once
 * every one is taken). Still changeable in the sheet and in "Project details".
 */
export function pickProjectColor(used: readonly string[], random: () => number = Math.random): string {
  const taken = new Set(used.map((hex) => hex.toUpperCase()));
  const free = PROJECT_COLORS.filter((option) => !taken.has(option.hex.toUpperCase()));
  const pool = free.length > 0 ? free : PROJECT_COLORS;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))].hex;
}

/** A hex as the store keeps it, "#8E3328"; null when it is not a six-digit hex ("8e3328" is fine). */
export function cleanHex(value: string): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  return match ? `#${match[1].toUpperCase()}` : null;
}

/**
 * The choices for "Project details": the project's palette first, then the eight, each hex
 * once (case aside), and the current color when it is none of them, named "Current color".
 */
export function colorChoices(palette: readonly PaletteColor[], current: string): ProjectColorOption[] {
  const seen = new Set<string>();
  const out: ProjectColorOption[] = [];
  const add = (name: string, hex: string) => {
    const clean = cleanHex(hex);
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push({ name, hex: clean });
  };
  palette.forEach((color) => add(color.name, color.hex));
  PROJECT_COLORS.forEach((color) => add(color.name, color.hex));
  const now = cleanHex(current);
  if (now && !seen.has(now)) out.unshift({ name: "Current color", hex: now });
  return out;
}
