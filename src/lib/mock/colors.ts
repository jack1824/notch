import type { PaletteColor } from "../types";

// Named colors from the mockups' palettes, shared by items and projects so color filters
// cluster the way they will with real palette naming (src/lib/palette.ts, M5).
// Every hex appears in docs/mockups (Studio, Swatchbook, Portfolio). The names come from the
// mockups too, except "Charcoal", "Denim" and "Kora" (the kora swatch card), which name
// mockup tiles that had none.

export const COLORS = {
  madderRed: { name: "Madder red", hex: "#8E3328" },
  laterite: { name: "Laterite", hex: "#B7793F" },
  monsoonGrey: { name: "Monsoon grey", hex: "#6F7479" },
  rawKhadi: { name: "Raw khadi", hex: "#E6DCC8" },
  rust: { name: "Rust", hex: "#8E4A2A" },
  wetStone: { name: "Wet stone", hex: "#5A5046" },
  sand: { name: "Sand", hex: "#D9C3A0" },
  kora: { name: "Kora", hex: "#D2B48C" },
  charcoal: { name: "Charcoal", hex: "#3B3F43" },
  indigo: { name: "Indigo", hex: "#2E3A87" },
  denim: { name: "Denim", hex: "#3D4F6B" },
  fadedDenim: { name: "Faded denim", hex: "#6C7FA8" },
  unbleached: { name: "Unbleached", hex: "#E8E4D8" },
  rustThread: { name: "Rust thread", hex: "#9A4A26" },
  moss: { name: "Moss", hex: "#2F3B2C" },
  turmeric: { name: "Turmeric", hex: "#C9A227" },
  riceWhite: { name: "Rice white", hex: "#EFE9DA" },
  templeOchre: { name: "Temple ochre", hex: "#7A5C10" },
  kumkum: { name: "Kumkum", hex: "#A12A2A" },
} as const satisfies Record<string, PaletteColor>;
