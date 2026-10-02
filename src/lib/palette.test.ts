import { describe, expect, it } from "vitest";
import { ciede2000, hexToLab } from "./color";
import { COLORS } from "./mock/colors";
import {
  MAX_PALETTE,
  namePalette,
  nearestName,
  PALETTE_NAMES,
  paletteFromHexes,
  referenceHex,
  withPaletteTags,
} from "./palette";

const MADDER = { name: "Madder red", hex: "#8E3328" };
const INDIGO = { name: "Indigo", hex: "#2E3A87" };
const RUST = { name: "Rust", hex: "#8E4A2A" };

describe("PALETTE_NAMES", () => {
  it("has about sixty unique names, in sentence case, with capital hexes", () => {
    expect(PALETTE_NAMES.length).toBeGreaterThanOrEqual(60);
    expect(PALETTE_NAMES.length).toBeLessThanOrEqual(70);
    expect(new Set(PALETTE_NAMES.map((color) => color.name)).size).toBe(PALETTE_NAMES.length);
    expect(new Set(PALETTE_NAMES.map((color) => color.hex)).size).toBe(PALETTE_NAMES.length);
    for (const color of PALETTE_NAMES) {
      expect(color.name).toMatch(/^[A-Z][a-z]*( [a-z]+)*$/);
      expect(color.hex).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("keeps every name and hex the mock data and mockups use", () => {
    const mock = [...Object.values(COLORS), { name: "Ivory", hex: "#F4EFE3" }, { name: "Deep indigo", hex: "#1F2754" }];
    for (const color of mock) {
      expect(PALETTE_NAMES).toContainEqual(color);
      expect(referenceHex(color.name)).toBe(color.hex);
    }
    expect(referenceHex("Not a color")).toBeNull();
  });

  it("keeps names apart, except the close pairs the mock data fixes", () => {
    const close = new Set([
      "Madder red|Kumkum",
      "Rust|Rust thread",
      "Sand|Kora",
      "Raw khadi|Unbleached",
      "Raw khadi|Rice white",
      "Raw khadi|Ivory",
      "Unbleached|Rice white",
      "Unbleached|Ivory",
      "Rice white|Ivory",
      "Ivory|Chalk white",
      "Unbleached|Chalk white",
      "Rice white|Chalk white",
    ]);
    PALETTE_NAMES.forEach((a, index) => {
      for (const b of PALETTE_NAMES.slice(index + 1)) {
        if (close.has(`${a.name}|${b.name}`)) continue;
        expect(ciede2000(hexToLab(a.hex), hexToLab(b.hex)), `${a.name} and ${b.name}`).toBeGreaterThanOrEqual(7.5);
      }
    });
  });
});

describe("nearestName", () => {
  it("names each listed color by its own name", () => {
    for (const color of PALETTE_NAMES) expect(nearestName(color.hex).name).toBe(color.name);
  });

  it("names colors a quantizer gives", () => {
    expect(nearestName("#8C342C").name).toBe("Madder red");
    expect(nearestName("#2C3C84").name).toBe("Indigo");
    expect(nearestName("#808080").name).toBe("Monsoon grey");
    expect(nearestName("#F5F5F5").name).toBe("Chalk white");
    expect(nearestName("#3C4451").name).toBe("Charcoal");
    expect(nearestName("#8c342c").distance).toBeLessThan(3);
  });
});

describe("namePalette", () => {
  it("gives nothing for nothing", () => {
    expect(namePalette([])).toEqual([]);
    expect(namePalette([{ hex: "#8E3328", population: 0 }])).toEqual([]);
    expect(namePalette([{ hex: "red", population: 10 }])).toEqual([]);
  });

  it("groups colors by name, keeps the picture's own hex, and drops specks", () => {
    // An Ajrakh print: two reds, indigo, charcoal, khadi and a 0.3% red speck.
    const palette = namePalette([
      { hex: "#943128", population: 400 },
      { hex: "#8C3428", population: 300 },
      { hex: "#2E3883", population: 250 },
      { hex: "#3B3B43", population: 200 },
      { hex: "#E6DCC4", population: 150 },
      { hex: "#F00000", population: 3 },
    ]);
    expect(palette).toEqual([
      { name: "Madder red", hex: "#943128" },
      { name: "Indigo", hex: "#2E3883" },
      { name: "Charcoal", hex: "#3B3B43" },
      { name: "Raw khadi", hex: "#E6DCC4" },
    ]);
  });

  it("keeps at most three neutrals, leaving room for a small accent", () => {
    const palette = namePalette([
      { hex: "#6C7174", population: 300 },
      { hex: "#393B40", population: 250 },
      { hex: "#A5A7A4", population: 200 },
      { hex: "#C9CBCA", population: 150 },
      { hex: "#1C1C1F", population: 100 },
      { hex: "#A12A2A", population: 8 },
    ]);
    expect(palette.map((color) => color.name)).toEqual(["Monsoon grey", "Charcoal", "Ash grey", "Kumkum"]);
  });

  it("keeps five at most, unique, most used first, and never two that read the same", () => {
    const colors = PALETTE_NAMES.slice(0, 12).map((color, index) => ({ hex: color.hex, population: 100 - index }));
    const palette = namePalette(colors);
    expect(palette).toHaveLength(MAX_PALETTE);
    expect(new Set(palette.map((color) => color.name)).size).toBe(palette.length);
    expect(palette.map((color) => color.name)).not.toContain("Kumkum");
    const order = palette.map((color) => colors.findIndex((candidate) => candidate.hex === color.hex));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("paletteFromHexes", () => {
  it("names what the browser sent the way the browser named it", () => {
    const palettes = [
      namePalette([
        { hex: "#943128", population: 400 },
        { hex: "#2E3883", population: 250 },
        { hex: "#E6DCC4", population: 150 },
      ]),
      namePalette(PALETTE_NAMES.slice(20, 40).map((color, index) => ({ hex: color.hex, population: 60 - index }))),
    ];
    for (const palette of palettes) expect(paletteFromHexes(palette.map((color) => color.hex))).toEqual(palette);
  });

  it("skips malformed hexes and repeated names, and keeps five", () => {
    expect(paletteFromHexes(["#8E3328", "nope", "#8e3329", "#2e3a87"])).toEqual([MADDER, INDIGO]);
    expect(paletteFromHexes(PALETTE_NAMES.map((color) => color.hex))).toHaveLength(MAX_PALETTE);
  });
});

describe("withPaletteTags", () => {
  it("puts the palette's names first, each tag once", () => {
    expect(withPaletteTags(["Someday", "Indigo"], [INDIGO, RUST])).toEqual(["Indigo", "Rust", "Someday"]);
  });

  it("drops the names of the palette it replaces", () => {
    expect(withPaletteTags(["Madder red", "Khadi"], [INDIGO], [MADDER])).toEqual(["Indigo", "Khadi"]);
  });
});
