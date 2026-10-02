import { describe, expect, it } from "vitest";
import {
  gcd,
  layoutLabel,
  layoutShift,
  mod,
  motifCopies,
  placeTiles,
  REPEAT_LAYOUTS,
  straightBlock,
  tileFlips,
  wrapFraction,
  type TileGrid,
} from "./layout";
import type { RepeatLayout } from "./types";

/**
 * The mockup's tile loop (RepeatMaker.dc.html:119-129), as it computes positions and flips,
 * without the styles: rows -1 to ceil(900 / px), columns -1 to ceil(700 / px), drawn from (24, 24).
 */
function mockupTiles(layout: "straight" | "half" | "brick" | "mirror", size: number) {
  const px = Math.round(size * 3.75);
  const tiles: { r: number; c: number; x: number; y: number; flipX: boolean; flipY: boolean; origin: boolean }[] = [];
  for (let r = -1; r < Math.ceil(900 / px) + 1; r++) {
    for (let c = -1; c < Math.ceil(700 / px) + 1; c++) {
      let x = c * px;
      let y = r * px;
      let flipX = false;
      let flipY = false;
      if (layout === "half" && Math.abs(c) % 2 === 1) y += px / 2;
      if (layout === "brick" && Math.abs(r) % 2 === 1) x += px / 2;
      if (layout === "mirror") {
        flipX = Math.abs(c) % 2 === 1;
        flipY = Math.abs(r) % 2 === 1;
      }
      tiles.push({ r, c, x: x + 24, y: y + 24, flipX, flipY, origin: r === 1 && c === 1 });
    }
  }
  return { px, tiles };
}

const MOCKUP_IDS: Record<"straight" | "half" | "brick" | "mirror", RepeatLayout> = {
  straight: "straight",
  half: "half_drop",
  brick: "brick",
  mirror: "mirror",
};

/** Each sampled point of the area lies in exactly one tile. */
function expectCovers(grid: TileGrid, width: number, height: number, step = 7) {
  for (let y = 0.5; y < height; y += step) {
    for (let x = 0.5; x < width; x += step) {
      const covering = grid.tiles.filter((t) => x >= t.x && x < t.x + t.width && y >= t.y && y < t.y + t.height);
      expect(covering, `point ${x}, ${y}`).toHaveLength(1);
    }
  }
}

describe("placeTiles", () => {
  it("reproduces the mockup's positions and flips for every layout and tile size", () => {
    for (const size of [28, 32, 37.3]) {
      for (const name of ["straight", "half", "brick", "mirror"] as const) {
        const { px, tiles: mockup } = mockupTiles(name, size);
        const grid = placeTiles({
          layout: MOCKUP_IDS[name],
          tileWidth: px,
          tileHeight: px,
          areaWidth: 700,
          areaHeight: 900,
          originX: 24,
          originY: 24,
        });
        // The mockup's tiles that show in the area are exactly ours.
        const showing = mockup.filter((t) => t.x < 700 && t.x + px > 0 && t.y < 900 && t.y + px > 0);
        expect(grid.tiles).toHaveLength(showing.length);
        for (const tile of showing) {
          const ours = grid.tiles.find((t) => t.row === tile.r && t.col === tile.c);
          expect(ours, `${name} ${size} r${tile.r} c${tile.c}`).toBeDefined();
          expect(ours).toMatchObject({ x: tile.x, y: tile.y, flipX: tile.flipX, flipY: tile.flipY });
        }
        // The mockup outlines tile (1, 1) as the origin.
        expect(grid.tiles.some((t) => t.row === 1 && t.col === 1)).toBe(true);
      }
    }
  });

  it("covers the area exactly once in every layout, custom drops and steps included", () => {
    const cases: { layout: RepeatLayout; offsetXPct?: number; offsetYPct?: number }[] = [
      { layout: "straight" },
      { layout: "half_drop" },
      { layout: "brick" },
      { layout: "mirror" },
      { layout: "custom", offsetYPct: 100 / 3 },
      { layout: "custom", offsetXPct: 25 },
      { layout: "custom", offsetYPct: 70 },
    ];
    for (const geometry of cases) {
      const grid = placeTiles({ ...geometry, tileWidth: 37, tileHeight: 23, areaWidth: 300, areaHeight: 211, originX: -11, originY: 5 });
      expectCovers(grid, 300, 211);
    }
  });

  it("drops each column and steps each row by the layout's offset", () => {
    const half = placeTiles({ layout: "half_drop", tileWidth: 10, tileHeight: 20, areaWidth: 40, areaHeight: 40 });
    const top = (col: number) => Math.min(...half.tiles.filter((t) => t.col === col).map((t) => t.y));
    expect([0, 1, 2, 3].map(top)).toEqual([0, -10, 0, -10]);

    const third = placeTiles({ layout: "custom", offsetYPct: 100 / 3, tileWidth: 10, tileHeight: 30, areaWidth: 40, areaHeight: 60 });
    const row0 = (col: number) => third.tiles.find((t) => t.col === col && t.row === 0)!.y;
    expect([0, 1, 2, 3].map(row0).map((y) => Math.round(y * 1000) / 1000)).toEqual([0, 10, 20, 0]);

    const brick = placeTiles({ layout: "brick", tileWidth: 20, tileHeight: 10, areaWidth: 40, areaHeight: 20 });
    expect(brick.tiles.filter((t) => t.row === 1).map((t) => t.x)).toEqual([-10, 10, 30]);
  });

  it("marks partial tiles and the part of each that shows", () => {
    const grid = placeTiles({ layout: "straight", tileWidth: 30, tileHeight: 30, areaWidth: 100, areaHeight: 100 });
    expect(grid.columns).toBe(4);
    expect(grid.rows).toBe(4);
    expect(grid.fullTiles).toBe(9);
    expect(grid.partialTiles).toBe(7);
    const corner = grid.tiles.find((t) => t.row === 3 && t.col === 3)!;
    expect(corner.partial).toBe(true);
    expect(corner.visible).toEqual({ x: 0, y: 0, width: 10, height: 10 });

    const shifted = placeTiles({ layout: "straight", tileWidth: 30, tileHeight: 30, areaWidth: 60, areaHeight: 30, originX: -12 });
    expect(shifted.tiles[0]).toMatchObject({ col: 0, x: -12, partial: true, visible: { x: 12, y: 0, width: 18, height: 30 } });
  });

  it("returns whole tiles only when the area is a whole number of tiles", () => {
    const grid = placeTiles({ layout: "mirror", tileWidth: 28, tileHeight: 28, areaWidth: 112, areaHeight: 56 });
    expect(grid.partialTiles).toBe(0);
    expect(grid.fullTiles).toBe(8);
    expect(grid.tiles.map((t) => [t.flipX, t.flipY])).toEqual([
      [false, false], [true, false], [false, false], [true, false],
      [false, true], [true, true], [false, true], [true, true],
    ]);
  });

  it("handles one tile, a tile bigger than the area, and odd sizes", () => {
    expect(placeTiles({ layout: "straight", tileWidth: 50, tileHeight: 50, areaWidth: 50, areaHeight: 50 }).tiles).toHaveLength(1);
    const big = placeTiles({ layout: "half_drop", tileWidth: 500, tileHeight: 500, areaWidth: 40, areaHeight: 40 });
    expect(big.tiles).toHaveLength(1);
    expect(big.tiles[0]).toMatchObject({ partial: true, visible: { width: 40, height: 40 } });
    const odd = placeTiles({ layout: "half_drop", tileWidth: 7, tileHeight: 13, areaWidth: 101, areaHeight: 99 });
    expectCovers(odd, 101, 99, 3);
  });

  it("returns no tiles for zero, negative or missing sizes", () => {
    const base = { layout: "straight" as const, tileWidth: 10, tileHeight: 10, areaWidth: 100, areaHeight: 100 };
    expect(placeTiles({ ...base, tileWidth: 0 }).tiles).toEqual([]);
    expect(placeTiles({ ...base, tileHeight: -5 }).tiles).toEqual([]);
    expect(placeTiles({ ...base, areaWidth: 0 }).tiles).toEqual([]);
    expect(placeTiles({ ...base, tileWidth: Number.NaN }).tiles).toEqual([]);
    expect(placeTiles({ ...base, areaHeight: Number.POSITIVE_INFINITY }).tiles).toEqual([]);
  });

  it("covers a metre of 44 inch fabric with 1 cm tiles, and refuses runaway areas", () => {
    const metre = placeTiles({ layout: "half_drop", tileWidth: 1, tileHeight: 1, areaWidth: 112, areaHeight: 100 });
    expect(metre.columns).toBe(112);
    expect(metre.fullTiles).toBe(112 * 99 + 56);
    expect(() =>
      placeTiles({ layout: "straight", tileWidth: 0.1, tileHeight: 0.1, areaWidth: 10_000, areaHeight: 10_000 }),
    ).toThrow(RangeError);
    expect(() =>
      placeTiles({ layout: "straight", tileWidth: 1, tileHeight: 1, areaWidth: 100, areaHeight: 100, maxTiles: 50 }),
    ).toThrow(/limit 50/);
  });
});

describe("layoutShift", () => {
  it("gives half-drop a 50% drop and brick a 50% step", () => {
    expect(layoutShift({ layout: "straight" })).toEqual({ drop: 0, step: 0 });
    expect(layoutShift({ layout: "mirror", offsetYPct: 40 })).toEqual({ drop: 0, step: 0 });
    expect(layoutShift({ layout: "half_drop" })).toEqual({ drop: 0.5, step: 0 });
    expect(layoutShift({ layout: "brick" })).toEqual({ drop: 0, step: 0.5 });
  });

  it("reads custom drops and steps in percent, wrapping and using the drop when both are set", () => {
    expect(layoutShift({ layout: "custom", offsetYPct: 25 })).toEqual({ drop: 0.25, step: 0 });
    expect(layoutShift({ layout: "custom", offsetXPct: 40 })).toEqual({ drop: 0, step: 0.4 });
    expect(layoutShift({ layout: "custom", offsetYPct: 150 })).toEqual({ drop: 0.5, step: 0 });
    expect(layoutShift({ layout: "custom", offsetYPct: 100 })).toEqual({ drop: 0, step: 0 });
    expect(layoutShift({ layout: "custom", offsetXPct: 30, offsetYPct: 20 })).toEqual({ drop: 0.2, step: 0 });
    expect(layoutShift({ layout: "custom", offsetYPct: Number.NaN })).toEqual({ drop: 0, step: 0 });
  });
});

describe("motifCopies", () => {
  const tile = { tileWidth: 100, tileHeight: 100 };

  it("draws a motif inside the tile once", () => {
    expect(motifCopies({ ...tile, layout: "half_drop", box: { x: 20, y: 20, width: 40, height: 40 } })).toEqual([{ dx: 0, dy: 0 }]);
  });

  it("wraps a motif crossing an edge or a corner back in on the opposite side", () => {
    expect(motifCopies({ ...tile, layout: "straight", box: { x: 90, y: 40, width: 20, height: 20 } })).toEqual([
      { dx: 0, dy: 0 },
      { dx: -100, dy: 0 },
    ]);
    expect(motifCopies({ ...tile, layout: "straight", box: { x: 90, y: 90, width: 20, height: 20 } })).toHaveLength(4);
  });

  it("shifts the wrapped copy by the drop or the step", () => {
    // Half-drop: the part past the right edge comes back on the left, half a tile lower.
    expect(motifCopies({ ...tile, layout: "half_drop", box: { x: 90, y: -5, width: 20, height: 20 } })).toEqual([
      { dx: 0, dy: 0 },
      { dx: 0, dy: 100 },
      { dx: -100, dy: 50 },
    ]);
    // Brick: the row below sits half a tile to the right, so the part past the bottom comes
    // back in at the top half a tile further right.
    expect(motifCopies({ ...tile, layout: "brick", box: { x: 30, y: 90, width: 20, height: 20 } })).toEqual([
      { dx: 0, dy: 0 },
      { dx: 50, dy: -100 },
    ]);
  });

  it("finds every copy of a motif larger than the tile", () => {
    const copies = motifCopies({ ...tile, layout: "custom", offsetXPct: 90, box: { x: -60, y: -150, width: 220, height: 400 } });
    // Each copy overlaps the tile, and no overlapping lattice position is missed.
    for (const { dx, dy } of copies) {
      expect(-60 + dx < 100 && -60 + dx + 220 > 0 && -150 + dy < 100 && -150 + dy + 400 > 0).toBe(true);
    }
    let expected = 0;
    for (let i = -20; i <= 20; i++) {
      for (let j = -20; j <= 20; j++) {
        const dx = i * 100 + j * 90;
        const dy = j * 100;
        if (-60 + dx < 100 && -60 + dx + 220 > 0 && -150 + dy < 100 && -150 + dy + 400 > 0) expected++;
      }
    }
    expect(copies).toHaveLength(expected);
  });

  it("does not wrap mirror tiles, and returns nothing for empty sizes", () => {
    expect(motifCopies({ ...tile, layout: "mirror", box: { x: 90, y: 90, width: 20, height: 20 } })).toEqual([{ dx: 0, dy: 0 }]);
    expect(motifCopies({ ...tile, layout: "straight", box: { x: 0, y: 0, width: 0, height: 10 } })).toEqual([]);
    expect(motifCopies({ tileWidth: 0, tileHeight: 100, layout: "straight", box: { x: 0, y: 0, width: 10, height: 10 } })).toEqual([]);
  });
});

describe("straightBlock", () => {
  it("is 1 x 1 for straight, 2 x 2 for mirror, 2 columns for half-drop and 2 rows for brick", () => {
    expect(straightBlock("straight")).toEqual({ columns: 1, rows: 1 });
    expect(straightBlock("mirror")).toEqual({ columns: 2, rows: 2 });
    expect(straightBlock("half_drop")).toEqual({ columns: 2, rows: 1 });
    expect(straightBlock("brick")).toEqual({ columns: 1, rows: 2 });
  });

  it("works out custom blocks from the pixel offsets", () => {
    expect(straightBlock("custom", { widthPx: 300, heightPx: 90, dropPx: 30, stepPx: 0 })).toEqual({ columns: 3, rows: 1 });
    expect(straightBlock("custom", { widthPx: 300, heightPx: 90, dropPx: 0, stepPx: 75 })).toEqual({ columns: 1, rows: 4 });
    expect(straightBlock("custom", { widthPx: 300, heightPx: 90, dropPx: 0, stepPx: 0 })).toEqual({ columns: 1, rows: 1 });
    // A 33% drop on a 3307 px tile never lines up within 16 tiles.
    expect(straightBlock("custom", { widthPx: 3307, heightPx: 3307, dropPx: 1091, stepPx: 0 })).toBeNull();
    expect(straightBlock("custom")).toBeNull();
  });
});

describe("helpers", () => {
  it("labels layouts as the mockup does", () => {
    expect(REPEAT_LAYOUTS.map((option) => option.label)).toEqual(["Straight", "Half-drop", "Brick", "Mirror", "Custom"]);
    expect(layoutLabel("half_drop")).toBe("Half-drop");
  });

  it("flips only mirror tiles, by column and row parity, negatives included", () => {
    expect(tileFlips("mirror", -1, -2)).toEqual({ flipX: true, flipY: false });
    expect(tileFlips("mirror", 3, 1)).toEqual({ flipX: true, flipY: true });
    expect(tileFlips("half_drop", 1, 1)).toEqual({ flipX: false, flipY: false });
  });

  it("wraps fractions, snapping float noise, and keeps modulo and gcd whole", () => {
    expect(wrapFraction(3 * (1 / 3))).toBe(0);
    expect(wrapFraction(-0.25)).toBe(0.75);
    expect(wrapFraction(Number.POSITIVE_INFINITY)).toBe(0);
    expect(mod(-1, 2)).toBe(1);
    expect(gcd(3543, 1181)).toBe(1181);
    expect(gcd(0, 7)).toBe(7);
  });
});
