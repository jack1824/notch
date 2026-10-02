import { describe, expect, it } from "vitest";
import { checkEdges, EDGE_THRESHOLDS } from "./edges";
import { flatImage, latticeTile, makeImage, noiseTile, rgb, seeded } from "./fixtures";
import { motifCopies } from "./layout";
import type { ImageDataLike, RepeatGeometry } from "./types";

const KHADI = rgb("#E6DCC8");
const KUMKUM = rgb("#8E3328");

const seam = (result: ReturnType<typeof checkEdges>, id: "left_right" | "top_bottom") =>
  result.seams.find((s) => s.seam === id)!;

describe("checkEdges: layouts", () => {
  it("passes a tile that repeats straight, in the straight layout", () => {
    const result = checkEdges(latticeTile(120, 120, {}), { layout: "straight" });
    expect(result.status).toBe("pass");
    expect(result.score).toBeLessThan(0.5);
    expect(result.worst.every((p) => p.deltaE < EDGE_THRESHOLDS.stretchWarning)).toBe(true);
  });

  it("passes a half-drop tile as half-drop and fails it as straight, on the left-right seam only", () => {
    const tile = latticeTile(120, 120, { drop: 0.5 });
    const asHalf = checkEdges(tile, { layout: "half_drop" });
    expect(asHalf.status).toBe("pass");
    expect(seam(asHalf, "left_right").shiftPx).toBe(60);

    const asStraight = checkEdges(tile, { layout: "straight" });
    expect(asStraight.status).toBe("error");
    expect(seam(asStraight, "left_right").status).toBe("error");
    expect(seam(asStraight, "top_bottom").status).toBe("pass");
    expect(asStraight.score).toBeGreaterThan(EDGE_THRESHOLDS.meanError);
  });

  it("passes a brick tile as brick and fails it as straight, on the top-bottom seam only", () => {
    const tile = latticeTile(120, 80, { step: 0.5 });
    expect(checkEdges(tile, { layout: "brick" }).status).toBe("pass");
    const asStraight = checkEdges(tile, { layout: "straight" });
    expect(seam(asStraight, "top_bottom").status).toBe("error");
    expect(seam(asStraight, "left_right").status).toBe("pass");
  });

  it("checks custom drops and steps by their percentage", () => {
    const third = latticeTile(120, 90, { drop: 1 / 3 });
    expect(checkEdges(third, { layout: "custom", offsetYPct: 100 / 3 }).status).toBe("pass");
    expect(checkEdges(third, { layout: "half_drop" }).status).toBe("error");
    const quarter = latticeTile(100, 60, { step: 0.25 });
    expect(checkEdges(quarter, { layout: "custom", offsetXPct: 25 }).status).toBe("pass");
    expect(checkEdges(quarter, { layout: "brick" }).status).toBe("error");
  });

  it("always passes a mirror repeat, since every tile meets its own flipped edge", () => {
    const gradient = makeImage(64, 48, (x, y) => [x * 4, y * 5, 90]);
    const result = checkEdges(gradient, { layout: "mirror" });
    expect(result.status).toBe("pass");
    expect(result.score).toBe(0);
    expect(result.seams.map((s) => s.meanDeltaE)).toEqual([0, 0]);
    // The same tile repeated straight breaks on both seams.
    expect(checkEdges(gradient, { layout: "straight" }).seams.map((s) => s.status)).toEqual(["error", "error"]);
  });
});

describe("checkEdges: what it catches", () => {
  it("fails a gradient that runs dark to light across the tile", () => {
    const gradient = makeImage(200, 50, (x) => [(x * 255) / 199, (x * 255) / 199, (x * 255) / 199]);
    const result = checkEdges(gradient, { layout: "straight" });
    expect(seam(result, "left_right")).toMatchObject({ status: "error" });
    expect(seam(result, "left_right").meanDeltaE).toBeGreaterThan(90);
    expect(seam(result, "top_bottom")).toMatchObject({ status: "pass", meanDeltaE: 0 });
  });

  it("fails a motif cut off at the right edge even though most of the edge matches", () => {
    // A 10 px stretch of a 200 px edge: the seam mean is only about 3, the stretch about 40.
    const cut = makeImage(200, 200, (x, y) => (x >= 188 && y >= 40 && y < 50 ? KUMKUM : KHADI));
    const result = checkEdges(cut, { layout: "straight" });
    const leftRight = seam(result, "left_right");
    expect(leftRight.meanMismatch).toBeLessThan(EDGE_THRESHOLDS.meanError);
    expect(leftRight.peakMismatch).toBeGreaterThan(EDGE_THRESHOLDS.stretchError);
    expect(result.status).toBe("error");
    // The stretch is reported where it is, for outlining in the preview.
    expect(leftRight.mismatches).toHaveLength(1);
    expect(leftRight.mismatches[0].from).toBeLessThanOrEqual(40);
    expect(leftRight.mismatches[0].to).toBeGreaterThanOrEqual(50);
    expect(result.worst[0]).toMatchObject({ seam: "left_right", x: 199, partnerX: 0 });
    expect(result.worst[0].y).toBeGreaterThanOrEqual(40);
    expect(result.worst[0].y).toBeLessThan(50);
    expect(result.worst[0].partnerY).toBe(result.worst[0].y);
  });

  it("points at the partner edge through the drop", () => {
    const cut = makeImage(200, 200, (x, y) => (x >= 188 && y >= 40 && y < 50 ? KUMKUM : KHADI));
    const result = checkEdges(cut, { layout: "half_drop" });
    const [worst] = result.worst;
    expect(worst.partnerY).toBe((worst.y - 100 + 200) % 200);
  });

  it("still catches a 3 px cut, and warns on a faint band along one edge", () => {
    const cut = makeImage(200, 200, (x, y) => (x >= 188 && y >= 40 && y < 43 ? KUMKUM : KHADI));
    expect(checkEdges(cut, { layout: "straight" }).status).toBe("error");
    // The last 4 columns 4 deltaE darker: a faint line at every join.
    const band = makeImage(200, 200, (x) => (x >= 196 ? [166, 156, 136] : [176, 166, 146]));
    const result = checkEdges(band, { layout: "straight" });
    expect(result.status).toBe("warning");
    expect(seam(result, "left_right").meanMismatch).toBeGreaterThan(EDGE_THRESHOLDS.meanWarning);
    expect(seam(result, "left_right").meanMismatch).toBeLessThan(EDGE_THRESHOLDS.meanError);
  });

  it("does not flag textured scans: pixel noise is seamless", () => {
    // The plan's raw rule (mean difference above deltaE 6) fails heavy grain; the baseline does not.
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const result = checkEdges(noiseTile(200, 200, [180, 160, 130], 40, seed), { layout: "straight" });
      expect(result.status, `seed ${seed}`).toBe("pass");
    }
    const heavy = checkEdges(noiseTile(200, 200, [180, 160, 130], 40, 1), { layout: "straight" });
    expect(seam(heavy, "left_right").meanDeltaE).toBeGreaterThan(EDGE_THRESHOLDS.meanError);
  });

  it("catches a step in tone on a grainy scan at nearly its full size", () => {
    // Light falling off across a scan: the right edge is `jump` levels lighter than the left.
    // The pixel baseline alone shrank these steps by the grain (deltaE 5.4 passed at +-20).
    const scan = (amplitude: number, jump: number, seed: number) => {
      const random = seeded(seed);
      return makeImage(600, 600, (x) => {
        const light = (jump * x) / 599;
        const n = (random() * 2 - 1) * amplitude;
        return [200 + light + n, 185 + light + n, 160 + light + n];
      });
    };
    for (const seed of [3, 7, 11]) {
      for (const amplitude of [0, 10, 20, 30]) {
        // 20 levels is a deltaE 7.2 step: an error under the plan's deltaE 6, grain or not.
        expect(checkEdges(scan(amplitude, 20, seed), { layout: "straight" }).status, `+-${amplitude} seed ${seed}`).toBe("error");
      }
      for (const amplitude of [0, 20, 40]) {
        // 15 levels is deltaE 5.4: a visible line, so at least a warning.
        const result = checkEdges(scan(amplitude, 15, seed), { layout: "straight" });
        expect(result.status, `+-${amplitude} seed ${seed}`).toBe("warning");
        expect(seam(result, "left_right").toneMismatch).toBeGreaterThan(3.9);
      }
      // Heavy grain (+-40) masks a little of a 7.2 step, but it still reads above 5.5.
      expect(seam(checkEdges(scan(40, 20, seed), { layout: "straight" }), "left_right").meanMismatch).toBeGreaterThan(5.5);
    }
  });

  it("passes a grainy tile that does repeat, in its own layout only", () => {
    const tile = latticeTile(300, 300, { drop: 0.5 });
    const random = seeded(5);
    const grainy = makeImage(300, 300, (x, y) => {
      const i = (y * 300 + x) * 4;
      const n = (random() * 2 - 1) * 30;
      return [tile.data[i] + n, tile.data[i + 1] + n, tile.data[i + 2] + n];
    });
    expect(checkEdges(grainy, { layout: "half_drop" }).status).toBe("pass");
    expect(checkEdges(grainy, { layout: "straight" }).status).toBe("error");
  });

  it("composites transparent pixels over the background color", () => {
    const tile = makeImage(40, 40, (x) => (x >= 36 ? [0, 0, 0, 0] : [...KHADI, 255]));
    expect(checkEdges(tile, { layout: "straight", background: "#E6DCC8" }).status).toBe("pass");
    expect(checkEdges(tile, { layout: "straight", background: "#17181F" }).status).toBe("error");
    // White is the default, like unprinted cloth.
    expect(checkEdges(tile, { layout: "straight" }).status).toBe("error");
    // Short hex codes work; an unreadable color falls back to white instead of throwing.
    expect(checkEdges(tile, { layout: "straight", background: "#fff" })).toEqual(checkEdges(tile, { layout: "straight" }));
    expect(checkEdges(makeImage(4, 4, () => [0, 0, 0, 0]), { layout: "straight", background: "#000" }).status).toBe("pass");
    for (const bad of ["", "white", "#12345", "#GGGGGG"]) {
      expect(checkEdges(tile, { layout: "straight", background: bad }).status, bad).toBe("error");
    }
  });
});

describe("checkEdges on tiles rendered with motifCopies", () => {
  /** A disc motif crossing the right and bottom edges, drawn with antialiasing at each copy. */
  function render(geometry: RepeatGeometry, wrap: boolean): ImageDataLike {
    const [w, h, cx, cy, r] = [120, 90, 112, 84, 22];
    const copies = wrap
      ? motifCopies({ ...geometry, tileWidth: w, tileHeight: h, box: { x: cx - r, y: cy - r, width: 2 * r, height: 2 * r } })
      : [{ dx: 0, dy: 0 }];
    return makeImage(w, h, (x, y) => {
      const d = Math.min(...copies.map(({ dx, dy }) => Math.hypot(x + 0.5 - (cx + dx), y + 0.5 - (cy + dy))));
      const t = Math.min(1, Math.max(0, r - d + 0.5));
      return [0, 1, 2].map((i) => KUMKUM[i] * t + KHADI[i] * (1 - t)) as [number, number, number];
    });
  }

  it("passes in every layout when the motif wraps, and fails when it is only clipped", () => {
    const layouts: RepeatGeometry[] = [
      { layout: "straight" },
      { layout: "half_drop" },
      { layout: "brick" },
      { layout: "custom", offsetYPct: 100 / 3 },
      { layout: "custom", offsetXPct: 25 },
    ];
    for (const geometry of layouts) {
      expect(checkEdges(render(geometry, true), geometry).status, JSON.stringify(geometry)).toBe("pass");
      expect(checkEdges(render(geometry, false), geometry).status, JSON.stringify(geometry)).toBe("error");
    }
    // A mirror tile needs no wrapping.
    expect(checkEdges(render({ layout: "mirror" }, true), { layout: "mirror" }).status).toBe("pass");
  });
});

describe("checkEdges: sizes", () => {
  it("handles one pixel, one row, one column and tiny tiles", () => {
    for (const [w, h] of [[1, 1], [1, 9], [9, 1], [2, 2], [3, 3], [2, 5]]) {
      const result = checkEdges(makeImage(w, h, (x, y) => [x * 40, y * 30, 100]), { layout: "half_drop" });
      expect(["pass", "warning", "error"]).toContain(result.status);
      expect(result.seams).toHaveLength(2);
    }
    expect(checkEdges(flatImage(1, 1, KHADI), { layout: "straight" })).toMatchObject({ status: "pass", score: 0, peak: 0 });
  });

  it("rounds an odd half-drop to a whole pixel", () => {
    const result = checkEdges(flatImage(10, 101, KHADI), { layout: "half_drop" });
    expect(seam(result, "left_right").shiftPx).toBe(51);
    expect(result.status).toBe("pass");
  });

  it("refuses an image with no pixels or too little data", () => {
    expect(() => checkEdges({ width: 0, height: 10, data: new Uint8ClampedArray(0) }, { layout: "straight" })).toThrow(RangeError);
    expect(() => checkEdges({ width: 10, height: 10, data: new Uint8ClampedArray(399) }, { layout: "straight" })).toThrow(
      /too short/,
    );
    expect(() => checkEdges({ width: 2.5, height: 10, data: new Uint8ClampedArray(400) }, { layout: "straight" })).toThrow(RangeError);
  });

  it("checks a 32 cm tile at 300 DPI (3780 px) quickly, reading only its edges", () => {
    const size = 3780;
    const data = new Uint8ClampedArray(size * size * 4).fill(200);
    let reads = 0;
    const counted: ImageDataLike = {
      width: size,
      height: size,
      data: new Proxy(data, {
        get(target, key) {
          if (typeof key === "string" && /^\d+$/.test(key)) reads++;
          return Reflect.get(target, key, target);
        },
      }) as unknown as ArrayLike<number>,
    };
    const started = performance.now();
    const result = checkEdges(counted, { layout: "half_drop" });
    expect(result.status).toBe("pass");
    expect(performance.now() - started).toBeLessThan(2000);
    // Four 4 px bands around the tile, 4 bytes per pixel: about 4 x 3780 x 4 x 4 reads.
    expect(reads).toBeLessThan(4 * size * 4 * 4 * 1.1);
  });
});
