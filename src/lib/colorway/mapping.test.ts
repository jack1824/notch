import { describe, expect, it } from "vitest";
import type { PaletteColor } from "../types";
import { leadingColorName, lightnessOf, mapAroundGround, mapToPalette } from "./mapping";
import { extractColors } from "./quantize";
import { flowerPrint } from "./test-images";
import type { SourceColor } from "./types";

const c = (name: string, hex: string): PaletteColor => ({ name, hex });
const source = (name: string, hex: string, count: number): SourceColor => ({ name, hex, count, share: 0 });

// The Monsoon project palette (src/lib/mock/projects.ts) and the Kolam one.
const MONSOON = [c("Madder red", "#8E3328"), c("Laterite", "#B7793F"), c("Monsoon grey", "#6F7479"), c("Raw khadi", "#E6DCC8")];
const NIGHT = [c("Deep indigo", "#1F2754"), c("Raw khadi", "#E6DCC8"), c("Turmeric", "#C9A227"), c("Faded denim", "#6C7FA8")];

const flower = extractColors(flowerPrint());
const hexes = (targets: readonly PaletteColor[]) => targets.map((target) => target.hex);

describe("mapToPalette", () => {
  it("maps the print onto its own project palette as itself", () => {
    expect(mapToPalette(flower, MONSOON)).toEqual([c("Raw khadi", "#E6DCC8"), c("Madder red", "#8E3328"), c("Monsoon grey", "#6F7479")]);
  });

  it("gives each source color its own palette color when there are enough", () => {
    // Two reds and a khadi onto a palette with one red: the bigger red keeps it.
    const sources = [source("Raw khadi", "#E6DCC8", 50), source("Madder red", "#8E3328", 30), source("Kumkum", "#A12A2A", 20)];
    const distinct = mapToPalette(sources, MONSOON);
    expect(hexes(distinct)).toEqual(["#E6DCC8", "#8E3328", "#B7793F"]);
    expect(new Set(hexes(distinct)).size).toBe(3);
    // Without the rule, both reds land on Madder red.
    expect(hexes(mapToPalette(sources, MONSOON, { distinct: false }))).toEqual(["#E6DCC8", "#8E3328", "#8E3328"]);
  });

  it("lets the biggest areas choose first", () => {
    // Kumkum is bigger here, so it takes Madder red and the smaller red moves on.
    const sources = [source("Madder red", "#8E3328", 10), source("Kumkum", "#A12A2A", 90)];
    expect(hexes(mapToPalette(sources, [c("Madder red", "#8E3328"), c("Laterite", "#B7793F")]))).toEqual(["#B7793F", "#8E3328"]);
  });

  it("shares palette colors evenly when the palette is smaller than the print", () => {
    const sources = [
      source("Raw khadi", "#E6DCC8", 40),
      source("Ivory", "#F4EFE3", 30),
      source("Rice white", "#EFE9DA", 20),
      source("Madder red", "#8E3328", 10),
    ];
    const targets = mapToPalette(sources, [c("Raw khadi", "#E6DCC8"), c("Charcoal", "#3B3F43")]);
    // ceil(4 / 2) = 2 uses each: two off-whites stay khadi, the third has to go dark.
    expect(hexes(targets).filter((hex) => hex === "#E6DCC8")).toHaveLength(2);
    expect(hexes(targets).filter((hex) => hex === "#3B3F43")).toHaveLength(2);
  });

  it("keeps fixed rows and counts a fixed palette color as used", () => {
    const fixed = [c("Madder red", "#8E3328"), null, null];
    const targets = mapToPalette(flower, MONSOON, { fixed });
    expect(targets[0]).toEqual(c("Madder red", "#8E3328"));
    // Madder red is taken, so the petals go to the next nearest: Laterite.
    expect(targets[1].hex).toBe("#B7793F");
    expect(targets[2].hex).toBe("#6F7479");
    // A fixed color outside the palette is kept too.
    expect(mapToPalette(flower, MONSOON, { fixed: [undefined, c("Kumkum", "#a12a2a")] })[1]).toEqual(c("Kumkum", "#A12A2A"));
  });

  it("keeps the print's colors with an empty palette, and maps nothing to nothing", () => {
    expect(hexes(mapToPalette(flower, []))).toEqual(hexes(flower));
    expect(mapToPalette([], MONSOON)).toEqual([]);
  });

  it("maps everything onto a one-color palette", () => {
    expect(hexes(mapToPalette(flower, [c("Indigo", "#2E3A87")]))).toEqual(["#2E3A87", "#2E3A87", "#2E3A87"]);
  });
});

describe("mapAroundGround", () => {
  it("swaps the ground and keeps each motif's contrast, as the mockup's Monsoon grey card", () => {
    // Colorways.dc.html:95: on a Monsoon grey ground the petals turn Raw khadi.
    const targets = mapAroundGround(flower, MONSOON, { ground: 0, groundTarget: 2 });
    expect(targets.map((target) => target.name)).toEqual(["Monsoon grey", "Raw khadi", "Madder red"]);
  });

  it("puts light motifs on a dark ground when the print had dark motifs on a light one", () => {
    // Colorways.dc.html:94, Night indigo: the light khadi ground goes Deep indigo.
    const targets = mapAroundGround(flower, NIGHT, { ground: 0, groundTarget: 0 });
    expect(targets[0].name).toBe("Deep indigo");
    const ground = lightnessOf(targets[0].hex);
    // The petals stood out most from the old ground, so they stand out most from the new one.
    expect(lightnessOf(targets[1].hex) - ground).toBeGreaterThan(lightnessOf(targets[2].hex) - ground);
    expect(lightnessOf(targets[2].hex)).toBeGreaterThan(ground);
    // The petals match the mockup's: Raw khadi. Its leaf is Faded denim, a hand choice; here
    // the leaf takes the next most contrasting color, Turmeric.
    expect(targets.map((target) => target.name)).toEqual(["Deep indigo", "Raw khadi", "Turmeric"]);
  });

  it("rotates the motifs through the palette, wrapping round", () => {
    const turn0 = mapAroundGround(flower, MONSOON, { ground: 0, groundTarget: 2, rotation: 0 });
    const turn1 = mapAroundGround(flower, MONSOON, { ground: 0, groundTarget: 2, rotation: 1 });
    const turn3 = mapAroundGround(flower, MONSOON, { ground: 0, groundTarget: 2, rotation: 3 });
    const turnBack = mapAroundGround(flower, MONSOON, { ground: 0, groundTarget: 2, rotation: -2 });
    expect(turn1[0]).toEqual(turn0[0]);
    expect(hexes(turn1)).not.toEqual(hexes(turn0));
    // Three colors are left beside the ground, so three turns come back to the start.
    expect(turn3).toEqual(turn0);
    expect(turnBack).toEqual(turn1);
  });

  it("keeps a fixed ground and fixed motifs", () => {
    const targets = mapAroundGround(flower, NIGHT, {
      ground: 0,
      groundTarget: 0,
      fixed: [c("Raw khadi", "#E6DCC8"), null, c("Moss", "#2F3B2C")],
    });
    expect(targets[0].name).toBe("Raw khadi");
    expect(targets[2].name).toBe("Moss");
    // Raw khadi is the ground, so the petals take another color.
    expect(targets[1].hex).not.toBe("#E6DCC8");
  });

  it("shares colors between neighbours when the palette is small", () => {
    const sources = [
      source("Raw khadi", "#E6DCC8", 50),
      source("Madder red", "#8E3328", 20),
      source("Monsoon grey", "#6F7479", 15),
      source("Laterite", "#B7793F", 10),
      source("Sand", "#D9C3A0", 5),
    ];
    const targets = mapAroundGround(sources, [c("Charcoal", "#3B3F43"), c("Ivory", "#F4EFE3"), c("Turmeric", "#C9A227")], {
      ground: 0,
      groundTarget: 0,
    });
    expect(targets[0].name).toBe("Charcoal");
    expect(new Set(hexes(targets.slice(1)))).toEqual(new Set(["#F4EFE3", "#C9A227"]));
    // The madder petals had the most contrast with khadi, so they take Ivory, the most with charcoal.
    expect(targets[1].name).toBe("Ivory");
  });

  it("paints everything one color with a one-color palette, and rejects a missing ground", () => {
    expect(hexes(mapAroundGround(flower, [c("Indigo", "#2E3A87")], { ground: 0, groundTarget: 0 }))).toEqual([
      "#2E3A87",
      "#2E3A87",
      "#2E3A87",
    ]);
    expect(() => mapAroundGround(flower, MONSOON, { ground: 5, groundTarget: 0 })).toThrow();
    expect(() => mapAroundGround(flower, MONSOON, { ground: 0, groundTarget: 9 })).toThrow();
    expect(mapAroundGround([], MONSOON, { ground: 0, groundTarget: 0 })).toEqual([]);
  });
});

describe("leadingColorName", () => {
  // Colorways.dc.html:93-99, verbatim: name, background, petals, centre, leaf, then names.
  const MOCKUP = [
    ["Laterite", "#D9C3A0", "#8E4A2A", "#F4EFE3", "#5A5046", ["Sand", "Rust", "Ivory", "Wet stone"]],
    ["Night indigo", "#1F2754", "#E6DCC8", "#C9A227", "#6C7FA8", ["Deep indigo", "Raw khadi", "Turmeric", "Faded denim"]],
    ["Monsoon grey", "#6F7479", "#E6DCC8", "#8E3328", "#3B3F43", ["Monsoon grey", "Raw khadi", "Madder red", "Charcoal"]],
    ["Turmeric", "#EFE3B8", "#B08A1E", "#8E3328", "#5E6B4E", ["Rice white", "Turmeric", "Madder red", "Moss"]],
    ["Moss", "#2F3B2C", "#D2B48C", "#EFE9DA", "#8E4A2A", ["Moss", "Kora", "Rice white", "Rust"]],
    ["Kumkum", "#F4EFE3", "#A12A2A", "#2E3A87", "#C9A227", ["Ivory", "Kumkum", "Indigo", "Turmeric"]],
    ["Charcoal", "#3B3F43", "#B7793F", "#E6DCC8", "#8E3328", ["Charcoal", "Laterite", "Raw khadi", "Madder red"]],
  ] as const;
  // Areas as the flower draws them: ground, petals, leaf, then the small centre.
  const areas = [{ count: 60 }, { count: 25 }, { count: 5 }, { count: 10 }];

  it("names a card by its ground, or its biggest colorful motif on a light neutral ground", () => {
    const names = MOCKUP.map(([, bg, petal, centre, leaf, labels]) =>
      leadingColorName([bg, petal, centre, leaf].map((hex, k) => c(labels[k], hex)), areas, 0),
    );
    // Five of the seven match the mockup; it calls Rust on sand "Laterite" (the Swatchbook
    // palette it came from) and Deep indigo "Night indigo".
    expect(names).toEqual(["Rust", "Deep indigo", "Monsoon grey", "Turmeric", "Moss", "Kumkum", "Charcoal"]);
  });

  it("falls back to the ground's name when no motif is colorful", () => {
    expect(leadingColorName([c("Ivory", "#F4EFE3"), c("Charcoal", "#3B3F43")], [{ count: 2 }, { count: 1 }], 0)).toBe("Ivory");
    expect(leadingColorName([], [], 0)).toBe("Colorway");
  });
});
