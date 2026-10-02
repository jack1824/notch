import { describe, expect, it } from "vitest";
import { layoutShift } from "@/lib/repeat";
import { checkTileSize, motifCrossesEdge, motifPlacement, motifPrintCm, pixelGeometry } from "./tile";

// The tile's geometry: where the motif sits for the settings (scale, rotation, spacing), its
// printed size for the resolution check, the check tile's size, and custom shifts on whole
// pixels. Drawing is checked in the browser; the engine's motifCopies is tested in
// src/lib/repeat.

describe("motifPlacement", () => {
  it("fits the whole motif inside the space left by the spacing, centred", () => {
    const placement = motifPlacement({ scale: 100, rotation: 0, spacing: 20 }, { width: 200, height: 100 }, 1000, 1000);
    expect(placement).toMatchObject({ width: 800, height: 400, cx: 500, cy: 500 });
    expect(placement?.box).toEqual({ x: 100, y: 300, width: 800, height: 400 });
  });

  it("scales from the fitted size and grows the box when rotated", () => {
    const placement = motifPlacement({ scale: 50, rotation: 90, spacing: 0 }, { width: 200, height: 100 }, 1000, 1000);
    expect(placement?.width).toBeCloseTo(500);
    expect(placement?.height).toBeCloseTo(250);
    // Turned a quarter, the box is tall.
    expect(placement?.box.width).toBeCloseTo(250);
    expect(placement?.box.height).toBeCloseTo(500);
  });

  it("lets a motif scaled past the tile cross its edges", () => {
    const small = motifPlacement({ scale: 100, rotation: 0, spacing: 10 }, { width: 100, height: 100 }, 400, 400);
    const large = motifPlacement({ scale: 150, rotation: 0, spacing: 10 }, { width: 100, height: 100 }, 400, 400);
    expect(small && motifCrossesEdge(small, 400, 400)).toBe(false);
    expect(large && motifCrossesEdge(large, 400, 400)).toBe(true);
  });

  it("gives nothing for a motif or tile without a size", () => {
    expect(motifPlacement({ scale: 100, rotation: 0, spacing: 0 }, { width: 0, height: 100 }, 400, 400)).toBeNull();
    expect(motifPlacement({ scale: 0, rotation: 0, spacing: 0 }, { width: 100, height: 100 }, 400, 400)).toBeNull();
  });
});

describe("motifPrintCm", () => {
  it("is the motif's share of the tile in cm", () => {
    const placement = motifPlacement({ scale: 100, rotation: 0, spacing: 20 }, { width: 100, height: 100 }, 1000, 1000)!;
    const size = motifPrintCm(placement, { width: 1000, height: 1000 }, { width: 28, height: 28 });
    expect(size.width).toBeCloseTo(22.4);
    expect(size.height).toBeCloseTo(22.4);
  });
});

describe("checkTileSize", () => {
  it("keeps the export's shape, at most 1024 px, with an even side for half-drop", () => {
    expect(checkTileSize({ layout: "straight", tileWidthCm: 28, tileHeightCm: 28, dpi: 300 })).toEqual({
      width: 1024,
      height: 1024,
    });
    const half = checkTileSize({ layout: "half_drop", tileWidthCm: 28, tileHeightCm: 37.3, dpi: 300 })!;
    expect(half.height).toBe(1024);
    expect(half.height % 2).toBe(0);
    expect(half.width).toBe(Math.round((3307 / 4406) * 1024));
  });

  it("does not enlarge a small tile", () => {
    expect(checkTileSize({ layout: "straight", tileWidthCm: 2.54, tileHeightCm: 2.54, dpi: 300 })).toEqual({
      width: 300,
      height: 300,
    });
    expect(checkTileSize({ layout: "straight", tileWidthCm: 0, tileHeightCm: 2.54, dpi: 300 })).toBeNull();
  });
});

describe("pixelGeometry", () => {
  it("snaps a custom drop or step to a whole pixel and leaves the other layouts alone", () => {
    const drop = layoutShift(pixelGeometry({ layout: "custom", offsetYPct: 33 }, 300, 301)).drop;
    expect(drop * 301).toBeCloseTo(99, 9);
    const step = layoutShift(pixelGeometry({ layout: "custom", offsetXPct: 25.1, offsetYPct: 0 }, 301, 300)).step;
    expect(step * 301).toBeCloseTo(76, 9);
    expect(pixelGeometry({ layout: "half_drop" }, 300, 300)).toEqual({ layout: "half_drop" });
  });
});
