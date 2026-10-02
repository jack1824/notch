import { describe, expect, it } from "vitest";
import { backgroundIndex, extractColors, paletteSources, setAllLocks, toggleLock } from "@/lib/colorway";
import { flowerPrint, GREY, KHADI, MADDER } from "@/lib/colorway/test-images";
import type { SavedColorwayView } from "@/lib/data/colorway";
import {
  buildGrid,
  colorsByArea,
  distinctLabels,
  refillGrid,
  repeatMakerLink,
  savedElsewhere,
  savedIdOf,
  savedKey,
  savedVariants,
  signature,
  topUpGrid,
  versionedTitle,
} from "./model";

// The studio's grid on the engine: the Bagru flower stand-in (khadi ground, madder petals,
// grey leaf), the Monsoon palette, and the seeded Laterite colorway reopening on it.

const print = flowerPrint();
const sources = extractColors(print, 3);
const ground = backgroundIndex(print, sources);
const monsoon = paletteSources({
  projects: [
    {
      id: "monsoon",
      title: "Monsoon, reworked in khadi",
      palette: [
        { name: "Madder red", hex: MADDER },
        { name: "Laterite", hex: "#B7793F" },
        { name: "Monsoon grey", hex: GREY },
        { name: "Raw khadi", hex: KHADI },
      ],
    },
  ],
  projectId: "monsoon",
})[0];
const laterite: SavedColorwayView = {
  id: "laterite",
  printId: "repeat:bagru",
  palette: [
    { name: "Sand", hex: "#D9C3A0" },
    { name: "Rust", hex: "#8E4A2A" },
    { name: "Wet stone", hex: "#5A5046" },
  ],
  outputSrc: null,
  createdAt: "2026-08-14T11:05:00+05:30",
};

describe("saved colorways", () => {
  it("reopen on the print's colors, locked, keyed by their id", () => {
    const [variant] = savedVariants([laterite], "repeat:bagru", sources, ground);
    expect(variant.key).toBe(savedKey("laterite"));
    expect(savedIdOf(variant.key)).toBe("laterite");
    expect(savedIdOf("project:monsoon/nearest")).toBeNull();
    expect(variant.locks).toEqual([true, true, true]);
    expect(signature(variant.targets)).toBe("#D9C3A0,#8E4A2A,#5A5046");
  });

  it("stay off the grid on another print or at another color count, and say so", () => {
    expect(savedVariants([laterite], "item:other", sources, ground)).toEqual([]);
    const four = extractColors(print, 2);
    expect(savedVariants([laterite], "repeat:bagru", four, 0)).toEqual([]);
    expect(savedElsewhere([laterite], "repeat:bagru", 2)).toEqual([laterite]);
    expect(savedElsewhere([laterite], "repeat:bagru", 3)).toEqual([]);
  });
});

describe("buildGrid", () => {
  it("puts the original first, then the saved colorways, then six to eight generated ones", () => {
    const saved = savedVariants([laterite], "repeat:bagru", sources, ground);
    const grid = buildGrid(sources, ground, monsoon, saved);
    expect(grid[0].original).toBe(true);
    expect(grid[1].key).toBe(savedKey("laterite"));
    // Eight cards, as the mockup's grid: the original, the saved one and six generated.
    expect(grid).toHaveLength(8);
    expect(new Set(grid.map((variant) => signature(variant.targets))).size).toBe(grid.length);
  });

  it("is only the original with an empty palette", () => {
    const grid = buildGrid(sources, ground, { id: "manual", kind: "manual", label: "Pick colors myself", colors: [] }, []);
    expect(grid).toHaveLength(1);
    expect(grid[0].original).toBe(true);
  });
});

describe("refillGrid", () => {
  it("keeps locked colorways and moves the rest on", () => {
    const grid = buildGrid(sources, ground, monsoon, []);
    const kept = setAllLocks(grid[1], true);
    const before = [grid[0], kept, ...grid.slice(2)];
    const after = refillGrid(before, sources, ground, monsoon);
    expect(after[1]).toEqual(kept);
    expect(after.slice(2).some((variant, i) => signature(variant.targets) !== signature(before[i + 2].targets))).toBe(true);
  });

  it("keeps a locked row inside a colorway", () => {
    const grid = buildGrid(sources, ground, monsoon, []);
    const one = toggleLock(grid[2], 0);
    const after = refillGrid([grid[0], grid[1], one, ...grid.slice(3)], sources, ground, monsoon);
    expect(after[2].targets[0]).toEqual(one.targets[0]);
  });

  it("tops a grid up from a palette that was empty", () => {
    const empty = buildGrid(sources, ground, { id: "manual", kind: "manual", label: "Pick colors myself", colors: [] }, []);
    const filled = refillGrid(empty, sources, ground, monsoon);
    expect(filled.length).toBeGreaterThanOrEqual(7);
    expect(new Set(filled.map((variant) => variant.key)).size).toBe(filled.length);
  });

  it("leaves the grid as it is without a palette", () => {
    const grid = buildGrid(sources, ground, monsoon, []);
    expect(refillGrid(grid, sources, ground, undefined)).toEqual(grid);
  });

  it("holds a card being saved as it is, with its own locks, while the rest move on", () => {
    const grid = buildGrid(sources, ground, monsoon, []);
    const saving = toggleLock(grid[3], 1);
    const before = [...grid.slice(0, 3), saving, ...grid.slice(4)];
    const after = refillGrid(before, sources, ground, monsoon, saving.key);
    expect(after[3]).toBe(saving);
    expect(after.filter((variant) => variant.key === saving.key)).toHaveLength(1);
    expect(after.slice(4).some((variant, i) => signature(variant.targets) !== signature(before[i + 4].targets))).toBe(true);
  });
});

describe("topUpGrid", () => {
  it("fills the grid back to seven colorways after a delete, leaving the others as they were", () => {
    const grid = buildGrid(sources, ground, monsoon, []);
    expect(grid.filter((variant) => !variant.original)).toHaveLength(7);
    const left = grid.filter((_, i) => i !== 2 && i !== 5);
    const after = topUpGrid(left, sources, ground, monsoon);
    expect(after.slice(0, left.length)).toEqual(left);
    expect(after.filter((variant) => !variant.original)).toHaveLength(7);
    expect(new Set(after.map((variant) => variant.key)).size).toBe(after.length);
    expect(new Set(after.map((variant) => signature(variant.targets))).size).toBe(after.length);
  });

  it("adds nothing to a full grid, an empty one or without a palette", () => {
    const grid = buildGrid(sources, ground, monsoon, []);
    expect(topUpGrid(grid, sources, ground, monsoon)).toEqual(grid);
    expect(topUpGrid([], sources, ground, monsoon)).toEqual([]);
    expect(topUpGrid(grid.slice(0, 3), sources, ground, undefined)).toEqual(grid.slice(0, 3));
  });
});

describe("distinctLabels", () => {
  it("tells apart palettes that share a label by their first two colors", () => {
    const labels = distinctLabels([
      { id: "item:a", label: "Swatchbook, Instagram", colors: [{ name: "Indigo", hex: "#2C3C84" }, { name: "Rust", hex: "#8E4A2A" }] },
      { id: "item:b", label: "Swatchbook, Instagram", colors: [{ name: "Sand", hex: "#D9C3A0" }] },
      { id: "item:c", label: "Swatchbook, Pinterest", colors: [{ name: "Sand", hex: "#D9C3A0" }] },
    ]);
    expect(labels.get("item:a")).toBe("Swatchbook, Instagram, indigo and rust");
    expect(labels.get("item:b")).toBe("Swatchbook, Instagram, sand");
    expect(labels.get("item:c")).toBe("Swatchbook, Pinterest");
  });

  it("numbers palettes whose label and colors both match", () => {
    const same = { label: "Swatchbook, Example Domain", colors: [{ name: "Ash grey", hex: "#A29EA0" }] };
    const labels = distinctLabels([
      { id: "x", ...same },
      { id: "y", ...same },
    ]);
    expect(labels.get("x")).toBe("Swatchbook, Example Domain, ash grey");
    expect(labels.get("y")).toBe("Swatchbook, Example Domain, ash grey (2)");
  });
});

describe("versionedTitle", () => {
  it("counts on from the picture a saved change follows", () => {
    expect(versionedTitle("Bagru flower, Laterite colorway", "Bagru flower, Laterite colorway")).toBe(
      "Bagru flower, Laterite colorway, version 2",
    );
    expect(versionedTitle("Bagru flower, Laterite colorway", "Bagru flower, Laterite colorway, version 2")).toBe(
      "Bagru flower, Laterite colorway, version 3",
    );
    expect(versionedTitle("Bagru flower, Rust colorway", null)).toBe("Bagru flower, Rust colorway, version 2");
  });

  it("stays within the title limit", () => {
    const title = versionedTitle("A".repeat(200), "A".repeat(200));
    expect(title.length).toBeLessThanOrEqual(200);
    expect(title.endsWith(", version 2")).toBe(true);
  });
});

describe("repeatMakerLink", () => {
  it("opens the Repeat Maker on the repeat being recolored", () => {
    expect(repeatMakerLink("/studio/tools/repeat-maker?project=p1", "r 1")).toBe("/studio/tools/repeat-maker?project=p1&repeat=r%201");
    expect(repeatMakerLink("/studio/tools/repeat-maker?project=p1", null)).toBe("/studio/tools/repeat-maker?project=p1");
  });
});

describe("colorsByArea", () => {
  it("lists each color once, in the sources' order", () => {
    expect(
      colorsByArea([
        { name: "A", hex: "#aaaaaa" },
        { name: "B", hex: "#BBBBBB" },
        { name: "A", hex: "#AAAAAA" },
      ]),
    ).toEqual(["#AAAAAA", "#BBBBBB"]);
  });
});

describe("ids shared with the data view", () => {
  it("match src/lib/data/colorway.ts", async () => {
    const data = await import("@/lib/data/colorway");
    const model = await import("./model");
    expect(model.COLORWAYS_PATH).toBe(data.COLORWAYS_PATH);
    expect(model.itemPrintId("a")).toBe(data.itemPrintId("a"));
  });
});
