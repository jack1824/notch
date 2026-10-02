import { describe, expect, it } from "vitest";
import { EXPORT_PRESETS } from "../print/presets";
import { checkEdges } from "../repeat/edges";
import { latticeTile, makeImage, rgb } from "../repeat/fixtures";
import {
  checkBleed,
  checkColorMode,
  checkFabricWidth,
  checkFileFormat,
  checkFonts,
  checkImageResolution,
  checkPageSize,
  checkResolution,
  checkScreenColors,
  checkSeamlessEdges,
  checkTileCropped,
  runPreflight,
  type PreflightCheck,
} from "./index";

const fabricRequest = {
  medium: "fabric" as const,
  tileWidthCm: 28,
  tileHeightCm: 28,
  edges: checkEdges(latticeTile(64, 64, {}), { layout: "straight" }),
  source: { kind: "vector" as const },
  fileType: "png",
  fromRepeatMaker: true,
};

const paperRequest = {
  medium: "paper" as const,
  page: { widthMm: 420, heightMm: 297 },
  contentTouchesEdge: false,
  images: [],
  fonts: [],
};

describe("runPreflight", () => {
  it("runs the fabric checks for the fabric sample and the paper checks for every other preset", () => {
    expect(runPreflight("fabric_sample", fabricRequest)).toHaveLength(7);
    for (const preset of EXPORT_PRESETS.filter((p) => p.medium === "paper")) {
      const checks = runPreflight(preset.id, { ...paperRequest, preset: preset.id });
      expect(checks.map((c) => c.id)).toEqual(["page_size", "bleed", "image_resolution", "fonts"]);
    }
  });

  it("runs the paper checks for the colorway sheet, per the plan", () => {
    const checks = runPreflight("colorway_sheet", { ...paperRequest, preset: "colorway_sheet" });
    expect(checks[0]).toMatchObject({ id: "page_size", status: "pass" });
  });

  it("refuses a request for the wrong medium", () => {
    expect(() => runPreflight("a3_jury_board", fabricRequest)).toThrow(/paper/);
    expect(() => runPreflight("fabric_sample", { ...paperRequest, preset: "fabric_sample" })).toThrow(/fabric/);
  });
});

/** Every message the checks can produce, from a spread of inputs. */
function allMessages(): PreflightCheck[] {
  const raster = (px: number, role: "motif" | "file") =>
    ({ kind: "raster", role, widthPx: px, heightPx: px, printWidthCm: 32, printHeightCm: 32 }) as const;
  const cut = makeImage(80, 80, (x, y) => (x > 70 && y < 30 ? rgb("#8E3328") : rgb("#E6DCC8")));
  const band = makeImage(200, 200, (x) => (x >= 196 ? [166, 156, 136] : [176, 166, 146]));
  return [
    checkSeamlessEdges({ edges: null }),
    checkSeamlessEdges({ edges: checkEdges(latticeTile(64, 64, {}), { layout: "straight" }) }),
    checkSeamlessEdges({ edges: checkEdges(latticeTile(64, 64, { drop: 0.5 }), { layout: "straight" }), tileWidthCm: 28 }),
    checkSeamlessEdges({ edges: checkEdges(cut, { layout: "straight" }) }),
    checkSeamlessEdges({ edges: checkEdges(band, { layout: "straight" }) }),
    ...[3780, 2500, 1000].flatMap((px) => [checkResolution({ source: raster(px, "motif"), tileWidthCm: 32, tileHeightCm: 32 }), checkResolution({ source: raster(px, "file"), tileWidthCm: 32, tileHeightCm: 32 })]),
    checkResolution({ source: { kind: "vector" }, tileWidthCm: 32, tileHeightCm: 32, exportDpi: 100 }),
    checkResolution({ source: { kind: "vector" }, tileWidthCm: 32, tileHeightCm: 32, exportDpi: 200 }),
    checkResolution({ source: { kind: "vector" }, tileWidthCm: 0, tileHeightCm: 32 }),
    ...[28, 32, 37.3, 28.5, 36.5, 110, 112, 113, 120, 0].map((tileWidthCm) => checkFabricWidth({ tileWidthCm })),
    ...["png", "tiff", "jpeg", "webp"].map(checkFileFormat),
    ...(["rgb", "cmyk", "grayscale"] as const).map(checkColorMode),
    checkScreenColors({ method: "digital", colorCount: null }),
    checkScreenColors({ method: "screen", colorCount: null }),
    checkScreenColors({ method: "screen", colorCount: 5 }),
    checkScreenColors({ method: "screen", colorCount: 12 }),
    checkTileCropped({ repeatWidthCm: 32, repeatHeightCm: 32, file: null }),
    checkTileCropped({ repeatWidthCm: 32, repeatHeightCm: 32, file: null, fromRepeatMaker: true }),
    checkTileCropped({ repeatWidthCm: 32, repeatHeightCm: 32, file: { widthPx: 100, heightPx: 100, repeatsAcross: 2, repeatsDown: 2 } }),
    checkTileCropped({ repeatWidthCm: 32, repeatHeightCm: 32, file: { widthPx: 100, heightPx: 100, transparentEdgePx: { top: 2, right: 0, bottom: 0, left: 0 } } }),
    checkTileCropped({
      repeatWidthCm: 32,
      repeatHeightCm: 32,
      file: { widthPx: 100, heightPx: 100, transparentEdgePx: { top: 2, right: 0, bottom: 0, left: 0 } },
      expectedPx: { widthPx: 100, heightPx: 100 },
    }),
    checkResolution({ source: raster(3780, "motif"), tileWidthCm: 32, tileHeightCm: 32, exportDpi: 600 }),
    checkTileCropped({ repeatWidthCm: 32, repeatHeightCm: 32, file: { widthPx: 100, heightPx: 60 } }),
    checkTileCropped({ repeatWidthCm: 32, repeatHeightCm: 32, file: { widthPx: 100, heightPx: 100 }, expectedPx: { widthPx: 90, heightPx: 90 } }),
    checkPageSize({ preset: "a3_jury_board", page: { widthMm: 420, heightMm: 297 } }),
    checkPageSize({ preset: "a4_portfolio", page: { widthMm: 420, heightMm: 297 } }),
    checkBleed({ contentTouchesEdge: false }),
    checkBleed({ contentTouchesEdge: true }),
    checkBleed({ contentTouchesEdge: true, bleedMm: 2 }),
    checkBleed({ contentTouchesEdge: true, bleedMm: 3 }),
    checkImageResolution([]),
    checkImageResolution([{ widthPx: 1200, heightPx: 900, placedWidthMm: 101.6, placedHeightMm: 76.2 }]),
    checkImageResolution([{ widthPx: 1000, heightPx: 750, placedWidthMm: 101.6, placedHeightMm: 76.2 }]),
    checkImageResolution([{ widthPx: 500, heightPx: 375, placedWidthMm: 101.6, placedHeightMm: 76.2 }]),
    checkFonts([]),
    checkFonts([{ name: "Hanken Grotesk", embedded: true }]),
    checkFonts([{ name: "Hanken Grotesk", embedded: false }]),
  ];
}

describe("copy rules (CLAUDE.md)", () => {
  const checks = allMessages();

  it("writes plain sentences: capital first, full stop last, no dashes as punctuation", () => {
    for (const { title, message } of checks) {
      expect(message, message).toMatch(/^[A-Z0-9]/);
      expect(message, message).toMatch(/\.$/);
      expect(`${title} ${message}`, message).not.toMatch(/[—–]/);
      expect(message, message).not.toMatch(/ - /);
    }
  });

  it("never puts a plural noun after the number 1", () => {
    for (const { message } of checks) expect(message, message).not.toMatch(/(^|[^\d.])1 (full )?(tiles|colors|screens|copies|images)\b/);
  });

  it("keeps titles in sentence case with no all-caps words beyond units and formats", () => {
    const allowed = new Set(["DPI", "PNG", "TIFF", "JPEG", "RGB", "CMYK", "PDF", "A3", "A4", "A2"]);
    for (const { title } of checks) {
      expect(title).toMatch(/^[A-Z]/);
      for (const word of title.split(/\s+/).slice(1)) {
        if (/^[A-Z]{2,}/.test(word)) expect(allowed.has(word), title).toBe(true);
      }
    }
  });

  it("never says NIFT, and every error or warning says what to do", () => {
    const action = /\b(set|enter|use|export|crop|save|upload|fix|check|merge|try|count)\b/i;
    for (const { message, status, fix } of checks) {
      expect(message).not.toMatch(/NIFT/i);
      // The action is in the words, or is the one-click fix (the mockup's bleed line).
      if ((status === "error" || status === "warning") && !fix) expect(message, message).toMatch(action);
    }
  });

  it("stores as plain JSON", () => {
    expect(JSON.parse(JSON.stringify(checks))).toEqual(checks);
  });
});
