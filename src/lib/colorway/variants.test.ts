import { describe, expect, it } from "vitest";
import type { PaletteColor } from "../types";
import { leadingColorName } from "./mapping";
import { extractColors } from "./quantize";
import { recolor } from "./recolor";
import { flowerPrint, GREY, KHADI, MADDER, SCATTERED_A, SCATTERED_B, scatteredPrint } from "./test-images";
import type { ColorwayVariant, PaletteSource } from "./types";
import {
  COLORWAY_COUNT,
  colorwayRecipes,
  colorwayRecord,
  generateColorways,
  manualColor,
  mappingRows,
  originalVariant,
  paletteSources,
  pickTarget,
  regenerateUnlocked,
  setAllLocks,
  toggleLock,
  variantFromRecord,
} from "./variants";

const c = (name: string, hex: string): PaletteColor => ({ name, hex });
const flower = extractColors(flowerPrint());

// Palettes the mockup's cards come from (Colorways.dc.html:93-99; src/lib/mock).
const MONSOON: PaletteSource = {
  id: "project:monsoon",
  kind: "project",
  label: "Monsoon project palette",
  colors: [c("Madder red", "#8E3328"), c("Laterite", "#B7793F"), c("Monsoon grey", "#6F7479"), c("Raw khadi", "#E6DCC8")],
};
const LATERITE: PaletteSource = {
  id: "item:laterite",
  kind: "swatchbook",
  label: "Swatchbook, Laterite wall after rain",
  colors: [c("Laterite", "#B7793F"), c("Rust", "#8E4A2A"), c("Wet stone", "#5A5046"), c("Sand", "#D9C3A0")],
};
const KOLAM: PaletteSource = {
  id: "project:kolam",
  kind: "project",
  label: "Kolam project palette",
  colors: [c("Turmeric", "#C9A227"), c("Rice white", "#EFE9DA"), c("Temple ochre", "#7A5C10"), c("Kumkum", "#A12A2A")],
};
const MOSS: PaletteSource = {
  id: "item:moss",
  kind: "swatchbook",
  label: "Swatchbook, moss and charcoal",
  colors: [c("Moss", "#2F3B2C"), c("Charcoal", "#3B3F43"), c("Sand", "#D9C3A0"), c("Rust", "#8E4A2A")],
};
const PALETTES = [MONSOON, LATERITE, KOLAM, MOSS];

const sig = (variant: ColorwayVariant) => variant.targets.map((target) => target.hex).join(",");

describe("colorwayRecipes", () => {
  it("starts with each palette's nearest match, then grounds alternating between palettes", () => {
    const recipes = colorwayRecipes([MONSOON, LATERITE]);
    expect(recipes.slice(0, 4).map((recipe) => recipe.key)).toEqual([
      "project:monsoon/nearest",
      "item:laterite/nearest",
      "project:monsoon/ground-0/turn-0",
      "item:laterite/ground-0/turn-0",
    ]);
    // Two nearest, then 4 grounds x 3 turns for each 4-color palette.
    expect(recipes).toHaveLength(2 + 2 * 4 * 3);
    expect(new Set(recipes.map((recipe) => recipe.key)).size).toBe(recipes.length);
  });

  it("skips empty palettes and gives a one-color palette one ground", () => {
    const one: PaletteSource = { id: "manual", kind: "manual", label: "Pick colors myself", colors: [c("Indigo", "#2E3A87")] };
    const empty: PaletteSource = { ...one, colors: [] };
    expect(colorwayRecipes([empty])).toEqual([]);
    expect(colorwayRecipes([one]).map((recipe) => recipe.key)).toEqual(["manual/nearest", "manual/ground-0/turn-0"]);
  });
});

describe("generateColorways", () => {
  const grid = generateColorways({ sources: flower, palettes: PALETTES });

  it("makes the mockup's grid of 8: the original first, then different colorways", () => {
    expect(grid).toHaveLength(8);
    expect(grid[0]).toMatchObject({ name: "Original", original: true, key: "original" });
    expect(grid[0].targets.map((target) => target.hex)).toEqual([KHADI, MADDER, GREY]);
    expect(new Set(grid.map(sig)).size).toBe(8);
    expect(new Set(grid.map((variant) => variant.name)).size).toBe(8);
    expect(new Set(grid.map((variant) => variant.key)).size).toBe(8);
    // Every color comes from a palette (or is the print's own).
    const allowed = new Set([...PALETTES.flatMap((p) => p.colors.map((color) => color.hex)), KHADI, MADDER, GREY]);
    expect(grid.every((variant) => variant.targets.every((target) => allowed.has(target.hex)))).toBe(true);
    // Unlocked to start with, and each remembers its palette.
    expect(grid.every((variant) => variant.locks.every((locked) => !locked))).toBe(true);
    expect(grid.slice(1).every((variant) => PALETTES.some((p) => p.id === variant.paletteId))).toBe(true);
  });

  it("is the same every time", () => {
    expect(generateColorways({ sources: flower, palettes: PALETTES })).toEqual(grid);
  });

  it("makes the plan's 6 to 8 colorways, with the original on top", () => {
    const colorways = (count?: number, includeOriginal = true) =>
      generateColorways({ sources: flower, palettes: PALETTES, count, includeOriginal }).filter((variant) => !variant.original).length;
    expect(COLORWAY_COUNT).toEqual({ min: 6, max: 8, default: 7 });
    expect(colorways()).toBe(7);
    expect(colorways(6)).toBe(6);
    expect(colorways(8)).toBe(8);
    expect(generateColorways({ sources: flower, palettes: PALETTES, count: 8 })).toHaveLength(9);
    expect(colorways(20)).toBe(8);
    expect(colorways(2)).toBe(6);
    expect(colorways(0)).toBe(6);
    expect(colorways(Number.NaN)).toBe(7);
    const without = generateColorways({ sources: flower, palettes: PALETTES, includeOriginal: false });
    expect(without).toHaveLength(7);
    expect(without.every((variant) => !variant.original)).toBe(true);
  });

  it("names clashing cards by their two leading colors", () => {
    const monsoonOnly = generateColorways({ sources: flower, palettes: [MONSOON] });
    expect(monsoonOnly).toHaveLength(8);
    expect(monsoonOnly.map((variant) => variant.name)).toEqual([
      "Original",
      "Madder red",
      "Laterite",
      "Monsoon grey",
      "Madder red and laterite",
      "Laterite and madder red",
      "Monsoon grey and madder red",
      "Laterite and raw khadi",
    ]);
  });

  it("never pads: a small palette gives only the colorways it can make", () => {
    const two: PaletteSource = { id: "manual", kind: "manual", label: "Pick colors myself", colors: [c("Indigo", "#2E3A87"), c("Ivory", "#F4EFE3")] };
    const small = generateColorways({ sources: flower, palettes: [two] });
    expect(small.length).toBeLessThan(6);
    expect(new Set(small.map(sig)).size).toBe(small.length);
    expect(generateColorways({ sources: flower, palettes: [] })).toHaveLength(1);
    expect(generateColorways({ sources: [], palettes: PALETTES })).toEqual([]);
  });

  it("keeps the colors the original locks in every colorway", () => {
    const kept = generateColorways({ sources: flower, palettes: PALETTES, keep: [true, false, false] });
    expect(kept[0].locks).toEqual([true, false, false]);
    expect(kept.every((variant) => variant.targets[0].hex === KHADI)).toBe(true);
    expect(kept.length).toBeGreaterThan(1);
  });
});

describe("regenerateUnlocked", () => {
  const grid = generateColorways({ sources: flower, palettes: PALETTES });

  it("keeps locked rows, fully locked cards and the original; changes the rest", () => {
    const edited = grid.map((variant, i) => (i === 1 ? setAllLocks(variant, true) : i === 2 ? toggleLock(variant, 0) : variant));
    const next = regenerateUnlocked(edited, { sources: flower, palettes: PALETTES });
    expect(next).toHaveLength(grid.length);
    expect(next[0]).toBe(edited[0]);
    expect(next[1]).toBe(edited[1]);
    expect(next[2].targets[0]).toEqual(edited[2].targets[0]);
    expect(next[2].locks).toEqual([true, false, false]);
    for (let i = 2; i < next.length; i += 1) expect(sig(next[i])).not.toBe(sig(edited[i]));
    // Nothing on the grid twice, names and keys still unique.
    expect(new Set(next.map(sig)).size).toBe(next.length);
    expect(new Set(next.map((variant) => variant.name)).size).toBe(next.length);
    expect(new Set(next.map((variant) => variant.key)).size).toBe(next.length);
  });

  it("is deterministic and moves on with each press", () => {
    const once = regenerateUnlocked(grid, { sources: flower, palettes: PALETTES });
    expect(regenerateUnlocked(grid, { sources: flower, palettes: PALETTES })).toEqual(once);
    const twice = regenerateUnlocked(once, { sources: flower, palettes: PALETTES });
    expect(twice.slice(1).map(sig)).not.toEqual(once.slice(1).map(sig));
    expect(new Set(twice.map(sig)).size).toBe(twice.length);
  });

  it("applies the original's kept colors to regenerated cards", () => {
    const keepGround = [toggleLock(grid[0], 0), ...grid.slice(1)];
    const next = regenerateUnlocked(keepGround, { sources: flower, palettes: PALETTES });
    expect(next.slice(1).every((variant) => variant.targets[0].hex === KHADI)).toBe(true);
  });

  it("draws from a newly chosen palette source", () => {
    const next = regenerateUnlocked(grid, { sources: flower, palettes: [KOLAM] });
    const kolam = new Set(KOLAM.colors.map((color) => color.hex));
    const changed = next.slice(1).filter((variant, i) => sig(variant) !== sig(grid[i + 1]));
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.every((variant) => variant.paletteId === KOLAM.id && variant.targets.every((target) => kolam.has(target.hex)))).toBe(true);
  });

  it("leaves cards alone when there is nothing to draw from", () => {
    expect(regenerateUnlocked(grid, { sources: flower, palettes: [] })).toEqual(grid);
    expect(regenerateUnlocked([], { sources: flower, palettes: PALETTES })).toEqual([]);
  });
});

describe("locks and manual picks", () => {
  const card = generateColorways({ sources: flower, palettes: PALETTES })[1];

  it("toggles one row, or the whole card", () => {
    expect(toggleLock(card, 1).locks).toEqual([false, true, false]);
    expect(toggleLock(toggleLock(card, 1), 1).locks).toEqual([false, false, false]);
    expect(toggleLock(card, 7)).toBe(card);
    expect(setAllLocks(card, true).locks).toEqual([true, true, true]);
  });

  it("sets and locks a picked color, but never on the original", () => {
    const picked = pickTarget(card, 2, c("Kumkum", "#a12a2a"));
    expect(picked.targets[2]).toEqual(c("Kumkum", "#A12A2A"));
    expect(picked.locks[2]).toBe(true);
    const original = originalVariant(flower);
    expect(pickTarget(original, 0, c("Kumkum", "#A12A2A"))).toBe(original);
  });

  it("reads a typed hex as a named color, or null", () => {
    expect(manualColor("#8e3328")).toEqual(c("Madder red", "#8E3328"));
    expect(manualColor(" 1F2754 ")).toEqual(c("Deep indigo", "#1F2754"));
    expect(manualColor("#E6D")).toEqual({ name: expect.any(String), hex: "#EE66DD" });
    expect(manualColor("madder")).toBeNull();
    expect(manualColor("#12345")).toBeNull();
    expect(manualColor("")).toBeNull();
  });
});

describe("mappingRows", () => {
  it("lists the selected card's rows as the mockup's Color mapping, ground first", () => {
    // Colorways.dc.html:94 and 111: Night indigo selected, mapped from the original.
    const night: ColorwayVariant = {
      ...originalVariant(flower),
      key: "night",
      name: "Night indigo",
      original: false,
      targets: [c("Deep indigo", "#1F2754"), c("Raw khadi", "#E6DCC8"), c("Faded denim", "#6C7FA8")],
      locks: [false, true, false],
    };
    expect(mappingRows(flower, night, 0)).toEqual([
      { index: 0, part: "Background", from: KHADI, fromName: "Raw khadi", to: "#1F2754", toName: "Deep indigo", locked: false },
      { index: 1, part: "Madder red", from: MADDER, fromName: "Madder red", to: "#E6DCC8", toName: "Raw khadi", locked: true },
      { index: 2, part: "Monsoon grey", from: GREY, fromName: "Monsoon grey", to: "#6C7FA8", toName: "Faded denim", locked: false },
    ]);
  });

  it("tells apart two source colors with one name, and follows the ground", () => {
    const sources = [
      { hex: "#8E3328", name: "Madder red", count: 50, share: 0.5 },
      { hex: "#8A3026", name: "Madder red", count: 30, share: 0.3 },
      { hex: "#E6DCC8", name: "Raw khadi", count: 20, share: 0.2 },
    ];
    const rows = mappingRows(sources, originalVariant(sources), 2);
    expect(rows.map((row) => row.part)).toEqual(["Madder red", "Madder red 2", "Background"]);
  });
});

describe("paletteSources", () => {
  const monsoon = { id: "p1", title: "Monsoon, reworked in khadi", palette: MONSOON.colors };
  const kolam = { id: "p2", title: "Kolam, knitted", palette: KOLAM.colors };

  it("lists the current project's palette first, then other projects, the Swatchbook and manual picks", () => {
    const options = paletteSources({
      projects: [kolam, monsoon],
      projectId: "p1",
      items: [
        { id: "i1", kind: "image", title: "Laterite wall after rain", source_label: null, palette: LATERITE.colors },
        { id: "i2", kind: "image", title: null, source_label: "Fort Kochi", palette: MOSS.colors },
        { id: "i3", kind: "image", title: null, source_label: null, palette: [c("Indigo", "#2E3A87"), c("Charcoal", "#3B3F43")] },
        { id: "i4", kind: "note", title: "Bagru notes", source_label: null, palette: [] },
        // Same colors as the Monsoon palette in another order: left out.
        { id: "i5", kind: "image", title: "Final look", source_label: null, palette: [...MONSOON.colors].reverse() },
      ],
      suggestions: [[c("Kumkum", "#A12A2A"), c("Ivory", "#F4EFE3")]],
    });
    expect(options.map((option) => option.label)).toEqual([
      "Monsoon project palette",
      "Kolam project palette",
      "Swatchbook, Laterite wall after rain",
      "Swatchbook, Fort Kochi",
      "Swatchbook, indigo and charcoal",
      "Assistant palette 1",
      "Pick colors myself",
    ]);
    expect(options.map((option) => option.id)).toEqual(["project:p1", "project:p2", "item:i1", "item:i2", "item:i3", "assistant:1", "manual"]);
    expect(options.at(-1)).toMatchObject({ kind: "manual", colors: [] });
  });

  it("always offers manual picks, even with nothing else", () => {
    expect(paletteSources({})).toEqual([{ id: "manual", kind: "manual", label: "Pick colors myself", colors: [] }]);
  });
});

describe("colorwayRecord and variantFromRecord", () => {
  const ids = {
    id: "cw1",
    owner_id: "o1",
    project_id: "p1",
    source_item_id: "i1",
    created_at: "2026-10-02T10:00:00+05:30",
  };

  it("saves a card as a colorways row and opens it again over the same print", () => {
    const card = generateColorways({ sources: flower, palettes: PALETTES })[2];
    const record = colorwayRecord(card, ids);
    expect(record).toEqual({ ...ids, repeat_id: null, output_item_id: null, name: null, palette: card.targets });
    expect(record.palette).not.toBe(card.targets);
    const back = variantFromRecord(record, flower);
    expect(back?.targets).toEqual(card.targets);
    expect(back?.name).toBe(leadingColorName(card.targets, flower, 0));
    expect(back?.key).toBe("saved:cw1");
  });

  it("reopens on the same colors and paints the same pixels, even for a print that once came up short", () => {
    for (const [rows, n] of [
      [SCATTERED_A, 9],
      [SCATTERED_A, 10],
      [SCATTERED_B, 10],
      [SCATTERED_B, 11],
    ] as const) {
      const print = scatteredPrint(rows);
      const sources = extractColors(print, n);
      const card = generateColorways({ sources, palettes: PALETTES })[1];
      const record = colorwayRecord(card, ids);
      expect(record.palette).toHaveLength(n);
      // Reopening quantizes the print again with the saved length.
      const again = extractColors(print, record.palette.length);
      expect(again).toEqual(sources);
      const back = variantFromRecord(record, again);
      expect(back?.targets).toEqual(card.targets);
      expect(recolor(print, again, back!.targets).data).toEqual(recolor(print, sources, card.targets).data);
    }
  });

  it("does not open a colorway saved for a different color count", () => {
    const record = colorwayRecord(originalVariant(flower), ids);
    expect(variantFromRecord(record, flower.slice(0, 2))).toBeNull();
    expect(variantFromRecord({ ...record, palette: [] }, [])).toBeNull();
  });
});
