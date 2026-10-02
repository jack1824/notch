import { describe, expect, it } from "vitest";
import { ID, items } from "./mock";
import { SOMEDAY_TAG as MODEL_SOMEDAY_TAG } from "@/components/studio/swatchbook/model";
import { colorClusters, deltaE, filterItems, inCluster, looksSimilar, SOMEDAY_TAG, tableCardSize, tagOptions } from "./swatchbook";
import type { Item } from "./types";

const aditiItems = items.filter((item) => item.owner_id === ID.aditi);
const byId = (id: string) => aditiItems.find((item) => item.id === id) as Item;

describe("deltaE", () => {
  it("is zero for the same color and large for different ones", () => {
    expect(deltaE("#8E3328", "#8e3328")).toBe(0);
    expect(deltaE("#8E3328", "#2E3A87")).toBeGreaterThan(40);
  });
});

describe("colorClusters", () => {
  it("groups Aditi's palettes into seven filter colors, in paint-box order", () => {
    const clusters = colorClusters(aditiItems);
    expect(clusters).toHaveLength(7);
    expect(clusters.map((cluster) => cluster.name)).toEqual([
      "Madder red",
      "Laterite",
      "Turmeric",
      "Indigo",
      "Charcoal",
      "Monsoon grey",
      "Raw khadi",
    ]);
    // Near reds join Madder red; the off-whites join Raw khadi.
    const red = clusters[0];
    expect(red.members).toEqual(expect.arrayContaining(["#8E3328", "#A12A2A", "#9A4A26"]));
    expect(clusters[6].members).toEqual(expect.arrayContaining(["#E8E4D8", "#EFE9DA"]));
  });

  it("returns nothing for notes and an empty Swatchbook", () => {
    expect(colorClusters([])).toEqual([]);
    expect(colorClusters([byId(ID.item.bagruNote)])).toEqual([]);
  });
});

describe("filterItems", () => {
  const clusters = colorClusters(aditiItems);
  const red = clusters[0];
  // The monsoon sky has no red in its palette, so this adds to the red matches.
  const grey = clusters.find((cluster) => cluster.name === "Monsoon grey")!;

  it("matches any selected color, and any selected tag, and both groups together", () => {
    expect(filterItems(aditiItems, { colors: [], tags: [] })).toHaveLength(aditiItems.length);
    const reds = filterItems(aditiItems, { colors: [red], tags: [] });
    expect(reds.every((item) => inCluster(item, red))).toBe(true);
    expect(reds.map((item) => item.id)).toContain(ID.item.ajrakh);

    const redOrGrey = filterItems(aditiItems, { colors: [red, grey], tags: [] });
    expect(redOrGrey.length).toBeGreaterThan(reds.length);
    expect(redOrGrey.map((item) => item.id)).toContain(ID.item.monsoonSky);

    const redBlockPrints = filterItems(aditiItems, { colors: [red], tags: ["Hand-block print"] });
    expect(redBlockPrints.map((item) => item.id).sort()).toEqual(
      [ID.item.ajrakh, ID.item.monsoonFinal].sort(),
    );
  });

  it("hides notes under a color filter", () => {
    const reds = filterItems(aditiItems, { colors: [red], tags: [] });
    expect(reds.some((item) => item.kind === "note")).toBe(false);
  });
});

describe("tagOptions", () => {
  it("lists tags that are not color names, most used first", () => {
    const tags = tagOptions(aditiItems);
    expect(tags.slice(0, 3)).toEqual(["Hand-block print", "Rain", "Khadi"]);
    expect(tags).toContain("A-line");
    expect(tags).not.toContain("Madder red");
  });
});

describe("looksSimilar", () => {
  it("ranks other images by shared palette colors and leaves out notes and itself", () => {
    const wall = byId(ID.item.lateriteWall);
    const similar = looksSimilar(wall, aditiItems);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar.length).toBeLessThanOrEqual(4);
    expect(similar.some((item) => item.id === wall.id || item.kind === "note")).toBe(false);
    const own = new Set(wall.palette.map((color) => color.name));
    for (const item of similar) {
      expect(item.palette.some((color) => own.has(color.name))).toBe(true);
    }
  });
});

describe("real palettes, where every picture has its own hexes", () => {
  // Three uploads whose colors were read in the browser: the names are shared, the hexes never.
  const upload = (id: string, created_at: string, palette: [string, string][]): Item => ({
    ...byId(ID.item.ajrakh),
    id,
    created_at,
    source: "upload",
    palette: palette.map(([name, hex]) => ({ name, hex })),
    tags: palette.map(([name]) => name),
  });
  const a = upload("a", "2026-10-01T10:00:00Z", [
    ["Madder red", "#943128"],
    ["Indigo", "#2E3883"],
    ["Raw khadi", "#E6DCC4"],
  ]);
  const b = upload("b", "2026-10-01T11:00:00Z", [
    ["Madder red", "#8C342C"],
    ["Charcoal", "#3C4046"],
    ["Raw khadi", "#E4DCCC"],
  ]);
  const c = upload("c", "2026-10-01T12:00:00Z", [
    ["Indigo", "#2C3C84"],
    ["Monsoon grey", "#6C7174"],
    ["Raw khadi", "#E8DEC9"],
  ]);
  const d = upload("d", "2026-10-01T13:00:00Z", [["Turmeric", "#C8A12A"]]);

  it("finds pictures that share color names", () => {
    expect(looksSimilar(a, [a, b, c, d]).map((item) => item.id)).toEqual(["c", "b"]);
    expect(looksSimilar(d, [a, b, c, d])).toEqual([]);
  });

  it("groups the filter row by name, drawn in each name's own color", () => {
    const clusters = colorClusters([a, b, c, d]);
    const red = clusters.find((cluster) => cluster.name === "Madder red");
    expect(red).toMatchObject({ id: "#8E3328", hex: "#8E3328", weight: 2 });
    expect(red?.members).toEqual(expect.arrayContaining(["#943128", "#8C342C"]));
    expect(clusters.find((cluster) => cluster.name === "Raw khadi")?.weight).toBe(3);
    expect(filterItems([a, b, c, d], { colors: [red!], tags: [] }).map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("matches a picture read since the clusters were made by its color names", () => {
    const red = colorClusters([a, b])[0];
    const later = upload("e", "2026-10-02T09:00:00Z", [["Madder red", "#913026"]]);
    expect(red.members).not.toContain("#913026");
    expect(inCluster(later, red)).toBe(true);
    expect(inCluster(later, { members: red.members })).toBe(false);
  });
});

describe("tableCardSize", () => {
  it("draws images at a sixth of their size, up to the largest mockup card", () => {
    expect(tableCardSize(1600, 2000)).toEqual({ tableWidth: 267, tableHeight: 333 });
    expect(tableCardSize(1080, 1320)).toEqual({ tableWidth: 180, tableHeight: 220 });
    // A phone photo keeps its shape at the largest width.
    expect(tableCardSize(4032, 3024)).toEqual({ tableWidth: 270, tableHeight: 203 });
    expect(tableCardSize(3024, 4032)).toEqual({ tableWidth: 255, tableHeight: 340 });
  });
});

describe("SOMEDAY_TAG", () => {
  it("is one tag, shared by the Swatchbook screen, the capture sheet and the share page", () => {
    expect(SOMEDAY_TAG).toBe("Someday");
    expect(MODEL_SOMEDAY_TAG).toBe(SOMEDAY_TAG);
  });
});
