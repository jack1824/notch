import { describe, expect, it } from "vitest";
import { checkEdges } from "../repeat/edges";
import { latticeTile, makeImage, rgb, tiled } from "../repeat/fixtures";
import { analyzeTileFile } from "../repeat/tile";
import {
  checkColorMode,
  checkFabricWidth,
  checkFileFormat,
  checkResolution,
  checkScreenColors,
  checkSeamlessEdges,
  checkTileCropped,
  fabricPreflight,
  normalizeFileType,
  type FabricPreflightInput,
} from "./fabric";
import { summarizeChecks } from "./summary";

const VECTOR = { kind: "vector" } as const;

/** The RepeatMaker mockup's state: a vector motif, a seamless tile, PNG, RGB, digital, 44 inch fabric. */
function repeatMakerInput(size: number): FabricPreflightInput {
  return {
    tileWidthCm: size,
    tileHeightCm: size,
    edges: checkEdges(latticeTile(96, 96, { drop: 0.5 }), { layout: "half_drop" }),
    source: VECTOR,
    fileType: "png",
    fromRepeatMaker: true,
  };
}

describe("fabricPreflight: the mockups", () => {
  it("reproduces the RepeatMaker mockup at 32 cm: one thing to fix, the partial tile", () => {
    // RepeatMaker.dc.html:140-153.
    const checks = fabricPreflight(repeatMakerInput(32));
    expect(checks.map((c) => c.id)).toEqual([
      "seamless_edges",
      "resolution",
      "fabric_width",
      "file_format",
      "color_mode",
      "screen_colors",
      "tile_cropped",
    ]);
    const byId = Object.fromEntries(checks.map((c) => [c.id, c]));
    expect(byId.seamless_edges).toMatchObject({
      status: "pass",
      title: "Seamless edges",
      message: "All four edges line up. The repeat will print without visible joins.",
    });
    expect(byId.resolution).toMatchObject({
      status: "pass",
      title: "Resolution at print size",
      message: "32 cm at 300 DPI, 3780 x 3780 px. Standard for fashion prints.",
    });
    expect(byId.fabric_width).toMatchObject({
      status: "warning",
      title: "Partial tile on 44 inch fabric",
      message: "The fabric fits 3.5 tiles, leaving a 16 cm cut-off. Try 28 cm or 37.3 cm for full tiles.",
      fix: { id: "set_tile_width", label: "Use 28 cm tiles", value: 28 },
    });
    expect(byId.color_mode).toMatchObject({
      status: "info",
      title: "Color mode",
      message: "RGB for digital textile printing. Ask the mill if they need CMYK.",
    });
    expect(summarizeChecks(checks)).toMatchObject({ short: "1 thing to fix", tone: "warning", blocksExport: false });
  });

  it("reproduces the mockup's 28 cm and 37.3 cm tiles: ready to print", () => {
    const at28 = fabricPreflight(repeatMakerInput(28));
    expect(at28.find((c) => c.id === "fabric_width")).toMatchObject({
      status: "pass",
      title: "Fits 44 inch fabric",
      message: "4 full tiles across 112 cm, no cut-off tile at the edge.",
    });
    // 3307 px is 299.97 DPI at 28 cm; it reads as 300 (PrintStudio.dc.html:100).
    expect(at28.find((c) => c.id === "resolution")!.message).toBe("28 cm at 300 DPI, 3307 x 3307 px. Standard for fashion prints.");
    expect(summarizeChecks(at28).label).toBe("Ready to print");

    const at373 = fabricPreflight(repeatMakerInput(37.3));
    expect(at373.find((c) => c.id === "fabric_width")!.message).toBe("3 full tiles across 112 cm, no cut-off tile at the edge.");
    expect(at373.find((c) => c.id === "resolution")!.message).toBe(
      "37.3 cm at 300 DPI, 4406 x 4406 px. Standard for fashion prints.",
    );
    expect(summarizeChecks(at373)).toMatchObject({ label: "Ready to print", tone: "success" });
  });
});

describe("checkSeamlessEdges", () => {
  it("says which edges break and how often the join repeats", () => {
    const halfTile = latticeTile(96, 96, { drop: 0.5 });
    const check = checkSeamlessEdges({ edges: checkEdges(halfTile, { layout: "straight" }), tileWidthCm: 32, tileHeightCm: 32 });
    expect(check).toMatchObject({
      status: "error",
      message:
        "The left and right edges do not line up, so a join will show every 32 cm across the fabric. Fix the motif where it crosses that edge.",
    });
    expect(check.detail).toMatchObject({ checked: true });

    const brickTile = latticeTile(96, 64, { step: 0.5 });
    expect(checkSeamlessEdges({ edges: checkEdges(brickTile, { layout: "straight" }), tileWidthCm: 30, tileHeightCm: 20 }).message).toBe(
      "The top and bottom edges do not line up, so a join will show every 20 cm down the fabric. Fix the motif where it crosses that edge.",
    );
  });

  it("covers both seams, a warning, unknown sizes and unread pixels", () => {
    const gradient = makeImage(60, 60, (x, y) => [x * 4, y * 4, 80]);
    expect(checkSeamlessEdges({ edges: checkEdges(gradient, { layout: "straight" }) }).message).toBe(
      "The edges do not line up on any side, so every join will show on the fabric. Fix the motif where it crosses the edges.",
    );
    const band = makeImage(200, 200, (x) => (x >= 196 ? [166, 156, 136] : [176, 166, 146]));
    expect(checkSeamlessEdges({ edges: checkEdges(band, { layout: "straight" }) })).toMatchObject({
      status: "warning",
      message: "The left and right edges nearly line up, but a faint join may show. Check the marked part of the edge.",
    });
    const cut = makeImage(80, 80, (x, y) => (x > 70 && y < 30 ? rgb("#8E3328") : rgb("#E6DCC8")));
    expect(checkSeamlessEdges({ edges: checkEdges(cut, { layout: "straight" }) }).message).toContain("so every join will show on the fabric");
    expect(checkSeamlessEdges({ edges: null })).toMatchObject({ status: "warning", detail: { checked: false } });
  });

  it("keeps the mismatched stretches in the detail, as plain JSON", () => {
    const cut = makeImage(200, 200, (x, y) => (x >= 188 && y >= 40 && y < 50 ? rgb("#8E3328") : rgb("#E6DCC8")));
    const check = checkSeamlessEdges({ edges: checkEdges(cut, { layout: "straight" }) });
    const parsed = JSON.parse(JSON.stringify(check));
    expect(parsed).toEqual(check);
    expect(parsed.detail.seams[0].mismatches[0].from).toBeLessThanOrEqual(40);
  });
});

describe("checkResolution", () => {
  const raster = (widthPx: number, heightPx: number, cm: number, role: "motif" | "file" = "file") =>
    ({ kind: "raster", role, widthPx, heightPx, printWidthCm: cm, printHeightCm: cm }) as const;

  it("uses the plan's thresholds on the rounded effective DPI", () => {
    // At 2.54 cm (one inch) the effective DPI is the pixel count.
    const at = (px: number) => checkResolution({ source: raster(px, px, 2.54), tileWidthCm: 2.54, tileHeightCm: 2.54 });
    expect(at(300).status).toBe("pass");
    expect(at(299.5).status).toBe("pass");
    expect(at(299.4).status).toBe("warning");
    expect(at(150).status).toBe("warning");
    expect(at(149.5).status).toBe("warning");
    expect(at(149.4).status).toBe("error");
    expect(at(10).status).toBe("error");
  });

  it("takes the lower axis, and the export DPI when it is lower", () => {
    const wide = checkResolution({ source: raster(3780, 1000, 32), tileWidthCm: 32, tileHeightCm: 32 });
    expect(wide.detail).toMatchObject({ effectiveDpi: 79, limitedBy: "source" });
    const lowExport = checkResolution({ source: VECTOR, tileWidthCm: 32, tileHeightCm: 32, exportDpi: 200 });
    expect(lowExport).toMatchObject({
      status: "warning",
      message: "Exporting at 200 DPI looks fine from a distance but soft up close. Export at 300 DPI, the standard for fashion prints.",
      fix: { id: "export_at_dpi", label: "Export at 300 DPI", value: 300 },
    });
    expect(checkResolution({ source: VECTOR, tileWidthCm: 32, tileHeightCm: 32, exportDpi: 100 }).status).toBe("error");
  });

  it("says how many pixels a motif or file needs", () => {
    expect(checkResolution({ source: raster(1063, 1063, 15, "motif"), tileWidthCm: 32, tileHeightCm: 32 })).toMatchObject({
      status: "warning",
      message: "The motif is 180 DPI at 15 cm. It will look soft up close; use a motif file of at least 1772 x 1772 px, or scale the motif down.",
    });
    expect(checkResolution({ source: raster(1210, 1210, 32), tileWidthCm: 32, tileHeightCm: 32 })).toMatchObject({
      status: "error",
      message:
        "This file is only 96 DPI at 32 cm, so it will print blurry. Use a file of at least 1890 x 1890 px (150 DPI), or 3780 x 3780 px for 300 DPI.",
    });
    expect(checkResolution({ source: raster(1210, 1210, 32), tileWidthCm: 32, tileHeightCm: 32 }).fix).toBeUndefined();
  });

  it("names the file's real pixel size: an even height for a half-drop", () => {
    // exportPixels makes a 28 cm half-drop tile 3307 x 3308 px so the drop is a whole pixel.
    expect(
      checkResolution({ source: VECTOR, tileWidthCm: 28, tileHeightCm: 28, geometry: { layout: "half_drop" } }),
    ).toMatchObject({
      message: "28 cm at 300 DPI, 3307 x 3308 px. Standard for fashion prints.",
      detail: { exportWidthPx: 3307, exportHeightPx: 3308 },
    });
    expect(
      fabricPreflight({ ...repeatMakerInput(28), geometry: { layout: "brick" } }).find((c) => c.id === "resolution")!.message,
    ).toBe("28 cm at 300 DPI, 3308 x 3307 px. Standard for fashion prints.");
  });

  it("names the export's DPI with its pixels, and the motif's DPI when it is lower", () => {
    // A 300 DPI motif exported at 600 DPI: the file is 7559 px, with 300 DPI of detail.
    expect(checkResolution({ source: raster(3780, 3780, 32, "motif"), tileWidthCm: 32, tileHeightCm: 32, exportDpi: 600 })).toMatchObject({
      status: "pass",
      message: "32 cm at 600 DPI, 7559 x 7559 px. The motif has 300 DPI of detail, standard for fashion prints.",
    });
    expect(checkResolution({ source: VECTOR, tileWidthCm: 32, tileHeightCm: 32, exportDpi: 600 }).message).toBe(
      "32 cm at 600 DPI, 7559 x 7559 px. Standard for fashion prints.",
    );
  });

  it("names non-square sizes in full", () => {
    expect(checkResolution({ source: VECTOR, tileWidthCm: 28, tileHeightCm: 37.3 }).message).toBe(
      "28 x 37.3 cm at 300 DPI, 3307 x 4406 px. Standard for fashion prints.",
    );
  });

  it("asks for sizes it cannot work with instead of reporting 0 DPI", () => {
    expect(checkResolution({ source: VECTOR, tileWidthCm: 0, tileHeightCm: 32 })).toMatchObject({ status: "warning" });
    expect(checkResolution({ source: raster(0, 0, 10), tileWidthCm: 10, tileHeightCm: 10 }).message).toBe(
      "Set the tile size and the image size to check the resolution.",
    );
  });
});

describe("checkFabricWidth", () => {
  it("names custom widths in cm and handles leftovers, short tiles and wide tiles", () => {
    expect(checkFabricWidth({ tileWidthCm: 30, fabricWidthCm: 120 })).toMatchObject({ status: "pass", title: "Fits 120 cm fabric" });
    expect(checkFabricWidth({ tileWidthCm: 36.5, fabricWidthCm: 147 }).message).toBe("4 full tiles across 147 cm, with 1 cm left at the edge.");
    // 3 cm over on 147 cm is just above 2% (2.94 cm): a warning, nearest suggestion first.
    // 147 / 4 is 36.75; 36.8 would overshoot the fabric, so the suggestion rounds down.
    expect(checkFabricWidth({ tileWidthCm: 36, fabricWidthCm: 147 })).toMatchObject({
      status: "warning",
      title: "Partial tile on 58 inch fabric",
      message: "The fabric fits 4.1 tiles, leaving a 3 cm cut-off. Try 36.7 cm or 29.4 cm for full tiles.",
    });
    // A last tile just short of whole is a partial tile (the plan), not a pass (the mockup).
    expect(checkFabricWidth({ tileWidthCm: 28.5 })).toMatchObject({
      status: "warning",
      message: "The fabric fits 3.9 tiles, leaving a 27 cm cut-off. Try 28 cm or 37.3 cm for full tiles.",
    });
    expect(checkFabricWidth({ tileWidthCm: 28.3 })).toMatchObject({ status: "warning", detail: { partialCm: 27.1, kind: "partial" } });
    expect(checkFabricWidth({ tileWidthCm: 120 })).toMatchObject({
      status: "warning",
      message: "The 120 cm tile is wider than the 112 cm fabric, so part of every tile is cut off. Try 112 cm or 56 cm for full tiles.",
      fix: { value: 112 },
    });
    expect(checkFabricWidth({ tileWidthCm: 0 })).toMatchObject({ status: "warning", title: "Fit on 44 inch fabric" });
  });

  it("says one tile, not one tiles, for a tile as wide as the fabric", () => {
    expect(checkFabricWidth({ tileWidthCm: 112 }).message).toBe("1 full tile across 112 cm, no cut-off tile at the edge.");
    expect(checkFabricWidth({ tileWidthCm: 110 }).message).toBe("1 full tile across 112 cm, with 2 cm left at the edge.");
    expect(checkFabricWidth({ tileWidthCm: 113 })).toMatchObject({
      status: "warning",
      message: "The 113 cm tile is wider than the 112 cm fabric, so part of every tile is cut off. Try 112 cm or 56 cm for full tiles.",
    });
  });
});

describe("format, color mode and screen colors", () => {
  it("passes PNG and TIFF, and warns on JPEG and the rest", () => {
    expect(checkFileFormat("image/png").status).toBe("pass");
    expect(checkFileFormat(".TIF")).toMatchObject({ status: "pass", message: "TIFF keeps every edge sharp, and printers accept PNG and TIFF." });
    expect(checkFileFormat("jpg")).toMatchObject({
      status: "warning",
      message: "JPEG blurs fine lines and can leave blocky marks along the joins. Save it as PNG or TIFF.",
      fix: { id: "export_png" },
    });
    expect(checkFileFormat("image/webp").message).toBe("Print shops may not open WebP files. Save it as PNG or TIFF.");
    expect(normalizeFileType("image/svg+xml")).toBe("svg");
  });

  it("always makes color mode a note", () => {
    for (const mode of ["rgb", "cmyk", "grayscale"] as const) expect(checkColorMode(mode).status).toBe("info");
    expect(checkColorMode().detail).toEqual({ colorMode: "rgb" });
  });

  it("warns when a screen print has more colors than screens (default 8)", () => {
    expect(checkScreenColors({ method: "digital", colorCount: 40 })).toMatchObject({ status: "pass" });
    expect(checkScreenColors({ method: "screen", colorCount: 8 })).toMatchObject({ status: "pass", message: "8 colors, within your 8 screens." });
    expect(checkScreenColors({ method: "screen", colorCount: 1, screens: 1 }).message).toBe("1 color, within your 1 screen.");
    expect(checkScreenColors({ method: "screen", colorCount: 11 })).toMatchObject({
      status: "warning",
      message: "This print has 11 colors but you have 8 screens. Merge similar colors in Colorway Studio, or plan for 11 screens.",
    });
    expect(checkScreenColors({ method: "screen", colorCount: 6, screens: 4 }).status).toBe("warning");
    expect(checkScreenColors({ method: "screen", colorCount: null }).status).toBe("info");
  });
});

describe("checkTileCropped", () => {
  const base = { repeatWidthCm: 32, repeatHeightCm: 32 };

  it("passes Repeat Maker's own export and a clean single tile", () => {
    expect(checkTileCropped({ ...base, fromRepeatMaker: true, file: null }).status).toBe("pass");
    const file = analyzeTileFile(latticeTile(120, 120, {}));
    expect(checkTileCropped({ ...base, file })).toMatchObject({
      status: "pass",
      message: "The file holds exactly one repeat, with no margins.",
    });
  });

  it("warns about a file of identical copies and asks which size was entered, without blocking the export", () => {
    const file = analyzeTileFile(tiled(latticeTile(60, 60, {}), 2, 2));
    expect(checkTileCropped({ ...base, file })).toMatchObject({
      status: "warning",
      message:
        "This file holds 4 identical copies of the design (2 across, 2 down). If 32 x 32 cm is the size of one copy, crop the file to a single tile. If it is the size of the whole file, it prints as it is.",
      detail: { repeatsAcross: 2, repeatsDown: 2 },
    });
    expect(checkTileCropped({ repeatWidthCm: 0, repeatHeightCm: 0, file }).message).toBe(
      "This file holds 4 identical copies of the design (2 across, 2 down). If you saved a preview, crop it to a single tile. A design that repeats on its own, like a check, prints as it is.",
    );
  });

  it("does not block a gingham whose checks divide the tile: the pixels match a saved preview", () => {
    // 4 checks across and down a 1200 px tile.
    const gingham = makeImage(1200, 1200, (x, y) => {
      const [a, b] = [Math.floor(x / 150) % 2, Math.floor(y / 150) % 2];
      return a && b ? rgb("#2E3A87") : a || b ? rgb("#8A8BA8") : rgb("#E6DCC8");
    });
    const check = checkTileCropped({ repeatWidthCm: 10, repeatHeightCm: 10, file: analyzeTileFile(gingham) });
    expect(check).toMatchObject({ status: "warning", detail: { repeatsAcross: 4, repeatsDown: 4 } });
    expect(summarizeChecks([check]).blocksExport).toBe(false);
  });

  it("keeps a spaced motif on a transparent ground that is exactly one repeat: a note, never an error", () => {
    // 3.2 cm at 300 DPI is 378 px; one centred motif with 90 px of transparent ground around it.
    const tile = makeImage(378, 378, (x, y) => (Math.hypot(x - 189, y - 189) < 99 ? [...rgb("#8E3328"), 255] : [0, 0, 0, 0]));
    const file = analyzeTileFile(tile);
    expect(file.transparentEdgePx.top).toBe(91);
    const check = checkTileCropped({ repeatWidthCm: 3.2, repeatHeightCm: 3.2, file, expectedPx: { widthPx: 378, heightPx: 378 } });
    expect(check).toMatchObject({
      status: "info",
      message: "The file holds exactly one repeat. Its transparent areas print as the base cloth, with no ink.",
    });
    const all = fabricPreflight({
      tileWidthCm: 3.2,
      tileHeightCm: 3.2,
      edges: checkEdges(tile, { layout: "straight" }),
      source: { kind: "raster", role: "file", widthPx: 378, heightPx: 378, printWidthCm: 3.2, printHeightCm: 3.2 },
      fileType: "png",
      tileFile: file,
      expectedTilePx: { widthPx: 378, heightPx: 378 },
    });
    expect(summarizeChecks(all)).toMatchObject({ errors: 0, blocksExport: false });
  });

  it("warns about transparent edges when the repeat's pixel size is unknown, and still fails empty files", () => {
    const framed = analyzeTileFile(makeImage(100, 100, (x) => (x < 6 ? [0, 0, 0, 0] : [200, 190, 170, 255])));
    expect(checkTileCropped({ ...base, file: framed })).toMatchObject({
      status: "warning",
      message:
        "The file has up to 6 px of transparent space at its edges, which prints as the base cloth between motifs. Keep it if the spacing is part of the design. If not, crop the file to one repeat.",
      detail: { transparentEdgePx: { left: 6 } },
    });
    const empty = analyzeTileFile(makeImage(10, 10, () => [0, 0, 0, 0]));
    expect(checkTileCropped({ ...base, file: empty }).message).toBe("Every pixel in this file is transparent. Export the tile again.");
  });

  it("checks the size before the transparent edges: a larger canvas around the tile is an error", () => {
    const file = { widthPx: 4000, heightPx: 4000, transparentEdgePx: { top: 0, right: 220, bottom: 220, left: 0 } };
    expect(checkTileCropped({ ...base, file, expectedPx: { widthPx: 3780, heightPx: 3780 } })).toMatchObject({
      status: "error",
      message: "The file is 4000 x 4000 px, but one repeat is 3780 x 3780 px. Crop it to one tile, or export the tile again.",
    });
  });

  it("passes a stripe print uploaded on its own", () => {
    const stripes = makeImage(360, 240, (_, y) => (y < 48 ? rgb("#8E3328") : y < 132 ? rgb("#E6DCC8") : rgb("#2E3A87")));
    expect(checkTileCropped({ repeatWidthCm: 30, repeatHeightCm: 20, file: analyzeTileFile(stripes) }).status).toBe("pass");
  });

  it("fails a file that is not one repeat's size or shape", () => {
    expect(
      checkTileCropped({ ...base, file: { widthPx: 4000, heightPx: 4000 }, expectedPx: { widthPx: 3780, heightPx: 3780 } }).message,
    ).toBe("The file is 4000 x 4000 px, but one repeat is 3780 x 3780 px. Crop it to one tile, or export the tile again.");
    expect(checkTileCropped({ ...base, file: { widthPx: 3781, heightPx: 3779 }, expectedPx: { widthPx: 3780, heightPx: 3780 } }).status).toBe(
      "pass",
    );
    expect(checkTileCropped({ ...base, file: { widthPx: 4000, heightPx: 3000 } })).toMatchObject({
      status: "error",
      message: "The file is 4000 x 3000 px, which is not the shape of a 32 x 32 cm repeat. Crop it to one repeat, or check the tile size.",
    });
  });

  it("checks a straight-repeat block file against the block's shape", () => {
    // A half-drop block is two 32 cm tiles wide.
    const block = { widthPx: 7560, heightPx: 3780 };
    expect(checkTileCropped({ ...base, file: block }).status).toBe("error");
    expect(checkTileCropped({ repeatWidthCm: 64, repeatHeightCm: 32, file: block }).status).toBe("pass");
    const viaPreflight = fabricPreflight({
      ...repeatMakerInput(32),
      fromRepeatMaker: false,
      tileFile: block,
      fileRepeatCm: { widthCm: 64, heightCm: 32 },
    });
    expect(viaPreflight.find((c) => c.id === "tile_cropped")?.status).toBe("pass");
    // The fit still uses the 32 cm tile, the repeat that shows across the fabric.
    expect(viaPreflight.find((c) => c.id === "fabric_width")?.title).toBe("Partial tile on 44 inch fabric");
  });

  it("warns when the pixels could not be read", () => {
    expect(checkTileCropped({ ...base, file: null })).toMatchObject({ status: "warning", detail: { checked: false } });
  });
});
