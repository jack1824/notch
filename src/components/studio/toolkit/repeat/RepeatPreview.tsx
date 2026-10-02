"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { gsap, MOTION_QUERIES, NOTCH_EASE, useGSAP } from "@/lib/gsap";
import { layoutShift, previewPxPerCm, type RepeatGeometry, type SeamResult } from "@/lib/repeat";
import { geometryOf, tileLine, type RepeatDraft } from "./draft";
import { drawTile, drawTiles, pixelGeometry } from "./tile";
import type { LoadedMotif } from "./useMotif";

// The live tiled preview (docs/SCREENS.md §15: "a live tiled preview (at least 3 x 3) on the
// dotted canvas, with a toggle to show tile boundaries; mismatched edges are outlined";
// RepeatMaker.dc.html:52-70). One tile is drawn from the motif and the settings (./tile.ts),
// then the engine places it over the view (placeTiles: half-drop columns, brick rows,
// mirror flips). The zoom is the mockup's 3.75 px per cm, smaller when a tile is so large
// that fewer than three would show each way (previewPxPerCm). Tile lines are the mockup's
// dashed indigo, the repeat's own tile (one in from the corner) has the 2px indigo outline,
// and the print check's broken stretches of edge are marked on it in the check's colors.
//
// The page's one orchestrated moment: when the layout changes, the columns drop (or the rows
// step) into their new place over 600ms on the Notch ease, so the student sees what a
// half-drop does to the cloth. From half-drop to brick the columns rise first, then the rows
// slide. With reduced motion the tiles are simply redrawn in place.

/** Where tile (0, 0) sits, CSS px (the mockup's 24). */
const ORIGIN = 24;

export interface PreviewMismatch {
  seams: readonly SeamResult[];
  /** The check tile's size: the stretches are positions on it. */
  tileSize: { width: number; height: number };
}

export interface RepeatPreviewProps {
  motif: LoadedMotif | null;
  draft: RepeatDraft;
  showLines: boolean;
  /** The print check's mismatched stretches, when the check is current. */
  mismatch?: PreviewMismatch | null;
  /** The phone sheet's small copy: no size label. */
  compact?: boolean;
  /** Shown over the canvas instead of tiles (no motif yet, loading, a problem). */
  overlay?: ReactNode;
  className?: string;
}

function cssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function RepeatPreview({ motif, draft, showLines, mismatch, compact = false, overlay, className }: RepeatPreviewProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const target = layoutShift(geometryOf(draft));
  // The shift drawn now; GSAP moves it towards the layout's when the layout changes.
  const shift = useRef({ drop: target.drop, step: target.step });
  const animating = useRef(false);
  const tileCache = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  // What draw() reads, kept current for GSAP's onUpdate.
  const latest = useRef({ motif, draft, showLines, mismatch, view });
  useEffect(() => {
    latest.current = { motif, draft, showLines, mismatch, view };
  });

  const draw = useCallback(() => {
    const element = canvas.current;
    const { motif: currentMotif, draft: d, showLines: lines, mismatch: marks, view: size } = latest.current;
    if (!element || size.width === 0 || size.height === 0) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(size.width * ratio);
    const height = Math.round(size.height * ratio);
    if (element.width !== width || element.height !== height) {
      element.width = width;
      element.height = height;
    }
    const context = element.getContext("2d");
    if (!context) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = d.background;
    context.fillRect(0, 0, width, height);
    if (!currentMotif) return;

    const perCm =
      previewPxPerCm({
        tileWidthCm: d.tileWidthCm,
        tileHeightCm: d.tileHeightCm,
        viewWidth: Math.max(1, size.width - ORIGIN),
        viewHeight: Math.max(1, size.height - ORIGIN),
      }) * ratio;
    const tileWidth = d.tileWidthCm * perCm;
    const tileHeight = d.tileHeightCm * perCm;
    if (!(tileWidth >= 1) || !(tileHeight >= 1)) return;
    const pixelWidth = Math.max(1, Math.round(tileWidth));
    const pixelHeight = Math.max(1, Math.round(tileHeight));
    const steady = pixelGeometry(geometryOf(d), pixelWidth, pixelHeight);
    const spec = { ...steady, scale: d.scale, rotation: d.rotation, spacing: d.spacing, background: d.background };

    const key = JSON.stringify([currentMotif.key, currentMotif.sample, spec, pixelWidth, pixelHeight]);
    if (tileCache.current?.key !== key) {
      const tile = tileCache.current?.canvas ?? document.createElement("canvas");
      tile.width = pixelWidth;
      tile.height = pixelHeight;
      const tileContext = tile.getContext("2d");
      if (!tileContext) return;
      drawTile(tileContext, currentMotif.image, currentMotif, spec, pixelWidth, pixelHeight);
      tileCache.current = { key, canvas: tile };
    }

    const geometry: RepeatGeometry = animating.current
      ? {
          layout: "custom",
          offsetYPct: shift.current.drop * 100,
          offsetXPct: shift.current.drop > 0 ? 0 : shift.current.step * 100,
        }
      : steady;
    const grid = drawTiles(context, tileCache.current.canvas, geometry, {
      tileWidth: pixelWidth,
      tileHeight: pixelHeight,
      areaWidth: width,
      areaHeight: height,
      originX: ORIGIN * ratio,
      originY: ORIGIN * ratio,
    });

    const indigo = cssVar("--indigo", "#2E3A87");
    if (lines) {
      context.save();
      context.strokeStyle = indigo;
      context.globalAlpha = 0.45;
      context.lineWidth = ratio;
      context.setLineDash([4 * ratio, 3 * ratio]);
      for (const tile of grid.tiles)
        context.strokeRect(tile.x + ratio / 2, tile.y + ratio / 2, tile.width - ratio, tile.height - ratio);
      context.restore();
    }
    const own = grid.tiles.find((tile) => tile.row === 1 && tile.col === 1) ?? grid.tiles[0];
    if (!own) return;
    context.save();
    context.strokeStyle = indigo;
    context.lineWidth = 2 * ratio;
    context.strokeRect(own.x + ratio, own.y + ratio, own.width - 2 * ratio, own.height - 2 * ratio);
    context.restore();

    // The check's broken stretches, on the tile's own edges: the right edge and the stretch of
    // the left edge it meets, the bottom edge and the stretch of the top edge it meets.
    if (marks && !animating.current) {
      const colors = { error: cssVar("--error", "#A12A2A"), warning: cssVar("--warning", "#B57A00") };
      context.save();
      context.lineWidth = 3 * ratio;
      context.lineCap = "butt";
      for (const seam of marks.seams) {
        if (seam.status === "pass") continue;
        context.strokeStyle = colors[seam.status];
        const across = seam.seam === "left_right";
        const scale = across ? own.height / marks.tileSize.height : own.width / marks.tileSize.width;
        for (const stretch of seam.mismatches) {
          for (const [from, to, edge] of [
            [stretch.from, stretch.to, "far"],
            [stretch.from - seam.shiftPx, stretch.to - seam.shiftPx, "near"],
          ] as const) {
            const length = seam.length;
            const start = ((from % length) + length) % length;
            const end = start + (to - from);
            for (const [a, b] of end > length
              ? [
                  [start, length],
                  [0, end - length],
                ]
              : [[start, end]]) {
              context.beginPath();
              if (across) {
                const x = edge === "far" ? own.x + own.width - 1.5 * ratio : own.x + 1.5 * ratio;
                context.moveTo(x, own.y + a * scale);
                context.lineTo(x, own.y + b * scale);
              } else {
                const y = edge === "far" ? own.y + own.height - 1.5 * ratio : own.y + 1.5 * ratio;
                context.moveTo(own.x + a * scale, y);
                context.lineTo(own.x + b * scale, y);
              }
              context.stroke();
            }
          }
        }
      }
      context.restore();
    }
  }, []);

  // The view's size.
  useEffect(() => {
    const element = wrap.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setView((current) => (current.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Every change redraws at once (a frame later for the size to settle).
  useEffect(() => {
    const frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [draw, motif, draft, showLines, mismatch, view]);

  // The layout change, animated.
  useGSAP(
    () => {
      const from = { ...shift.current };
      if (from.drop === target.drop && from.step === target.step) return;
      gsap.killTweensOf(shift.current);
      const media = gsap.matchMedia();
      media.add({ motionOk: MOTION_QUERIES.motionOk, reduceMotion: MOTION_QUERIES.reduceMotion }, (context) => {
        if (context.conditions?.reduceMotion || draft.layout === "mirror") {
          shift.current = { drop: target.drop, step: target.step };
          animating.current = false;
          draw();
          return;
        }
        animating.current = true;
        const timeline = gsap.timeline({
          defaults: { ease: NOTCH_EASE },
          onUpdate: draw,
          onComplete: () => {
            animating.current = false;
            draw();
          },
        });
        // Drop and step never mix (a tile cannot shift both ways): undo one, then do the other.
        if (from.drop > 0 && target.step > 0) {
          timeline.to(shift.current, { drop: 0, duration: 0.35 }).to(shift.current, { step: target.step, duration: 0.35 });
        } else if (from.step > 0 && target.drop > 0) {
          timeline.to(shift.current, { step: 0, duration: 0.35 }).to(shift.current, { drop: target.drop, duration: 0.35 });
        } else {
          timeline.to(shift.current, { drop: target.drop, step: target.step, duration: 0.6 });
        }
      });
      return () => media.revert();
    },
    { dependencies: [target.drop, target.step], scope: wrap },
  );

  return (
    <div ref={wrap} className={cx("relative overflow-hidden", className)} style={{ backgroundColor: draft.background }}>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
      {overlay ? (
        <div className="absolute inset-0 flex items-center justify-center bg-canvas p-6 pattern-dots">{overlay}</div>
      ) : null}
      {!compact && !overlay ? (
        <p className="absolute bottom-4 left-4 border border-line bg-card/95 px-3 py-2 font-mono text-12 text-ink">
          {tileLine(draft)}
        </p>
      ) : null}
    </div>
  );
}
