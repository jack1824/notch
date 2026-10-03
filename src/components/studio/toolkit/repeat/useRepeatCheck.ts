"use client";

import { useEffect, useState } from "react";
import { fabricPreflight, type PreflightCheck, type ResolutionSource } from "@/lib/preflight";
import { canvasLimitsFor, checkEdges, validateRepeatSpec, type EdgeCheckResult, type RepeatGeometry } from "@/lib/repeat";
import { geometryOf, type RepeatDraft } from "./draft";
import { checkTileSize, drawTile, motifPlacement, motifPrintCm, pixelGeometry } from "./tile";
import type { LoadedMotif } from "./useMotif";

// The Repeat Maker's live print check (docs/SCREENS.md §15: "The edge check and the other
// fabric checks (§26) run continuously"; RepeatMaker.dc.html:93-107). A short moment after
// each change, the tile is drawn at the check's size (the export's shape, at most 1024 px)
// and its pixels go through the engine's edge check; then the seven fabric checks run on the
// result, the tile's real size, the export DPI and the fabric width. The motif's own
// resolution is judged at the size it prints inside the tile (a drawn sample is vector).
//
// Problems with the settings themselves (no size, a custom drop and step both set, a tile
// this device cannot draw) come from validateRepeatSpec and stop the check until they are
// fixed.

export interface RepeatCheck {
  /** What the checks ran on; the tool shows a check as current only when it matches. */
  key: string;
  checks: PreflightCheck[];
  edges: EdgeCheckResult | null;
  /** The check tile's size, px: the edge stretches are positions on it. */
  tileSize: { width: number; height: number };
  /** The geometry the tile was checked with (custom shifts on whole pixels). */
  geometry: RepeatGeometry;
}

/** How long the settings rest before the check runs again. */
const SETTLE_MS = 120;

export function checkKey(motif: LoadedMotif | null, draft: RepeatDraft): string {
  return JSON.stringify([motif?.key ?? null, motif?.sample ?? false, draft]);
}

/** Plain sentences on what is wrong with the settings; empty when the repeat can be drawn. */
export function settingProblems(draft: RepeatDraft): string[] {
  const canvas =
    typeof navigator === "undefined"
      ? undefined
      : canvasLimitsFor({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints });
  return validateRepeatSpec({
    ...geometryOf(draft),
    tileWidthCm: draft.tileWidthCm,
    tileHeightCm: draft.tileHeightCm,
    dpi: draft.dpi,
    canvas,
  });
}

/** Runs the check now: the tile at the check's size, its edges, then the seven fabric checks. Null when there is no tile to draw. */
export function runRepeatCheck(motif: LoadedMotif, draft: RepeatDraft): RepeatCheck | null {
  const size = checkTileSize({
    ...geometryOf(draft),
    tileWidthCm: draft.tileWidthCm,
    tileHeightCm: draft.tileHeightCm,
    dpi: draft.dpi,
  });
  if (!size) return null;
  const geometry = pixelGeometry(geometryOf(draft), size.width, size.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const spec = {
    ...geometry,
    scale: draft.scale,
    rotation: draft.rotation,
    spacing: draft.spacing,
    background: draft.background,
  };
  drawTile(context, motif.image, motif, spec, size.width, size.height);
  let edges: EdgeCheckResult | null = null;
  try {
    edges = checkEdges(context.getImageData(0, 0, size.width, size.height), { ...geometry, background: draft.background });
  } catch {
    // Unreadable pixels: the check says the edges were not checked.
  }
  const placement = motifPlacement(spec, motif, size.width, size.height);
  const printed = placement
    ? motifPrintCm(placement, size, { width: draft.tileWidthCm, height: draft.tileHeightCm })
    : { width: draft.tileWidthCm, height: draft.tileHeightCm };
  const source: ResolutionSource = motif.sample
    ? { kind: "vector" }
    : {
        kind: "raster",
        role: "motif",
        widthPx: motif.width,
        heightPx: motif.height,
        printWidthCm: printed.width,
        printHeightCm: printed.height,
      };
  const checks = fabricPreflight({
    tileWidthCm: draft.tileWidthCm,
    tileHeightCm: draft.tileHeightCm,
    edges,
    source,
    exportDpi: draft.dpi,
    fabricWidthCm: draft.fabricWidthCm,
    fileType: motif.fileType,
    colorMode: "rgb",
    printMethod: "digital",
    geometry: geometryOf(draft),
    fromRepeatMaker: true,
  });
  return { key: checkKey(motif, draft), checks, edges, tileSize: size, geometry };
}

export function useRepeatCheck(motif: LoadedMotif | null, draft: RepeatDraft, problems: readonly string[]): RepeatCheck | null {
  const [check, setCheck] = useState<RepeatCheck | null>(null);
  const key = checkKey(motif, draft);
  const blocked = problems.length > 0;

  useEffect(() => {
    if (!motif || blocked) return;
    const timer = window.setTimeout(() => setCheck(runRepeatCheck(motif, draft)), SETTLE_MS);
    return () => window.clearTimeout(timer);
    // `draft` is read through `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, motif, blocked]);

  return motif && !blocked ? check : null;
}
