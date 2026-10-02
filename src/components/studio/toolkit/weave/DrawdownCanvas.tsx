"use client";

import { useEffect, useRef } from "react";
import { cx } from "@/lib/cx";
import { DURATION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import { renderDrawdown, type Draft, type Drawdown } from "@/lib/weave";
import { paint } from "./download";
import type { CellRect } from "./model";

// The live drawdown (WeaveStudio.dc.html:64-67): the engine's pixels (renderDrawdown with the
// editor's grid), painted on a canvas, because a 400 x 400 draft is 160,000 cells. Painted at
// one pixel per pixel and scaled by the browser without smoothing, so cells stay crisp on
// high-density screens. When the studio asks, the longest float is outlined so it shows on any
// thread color: a 2px ink line over the grid lines around the run, with a 1px light line just
// inside it (ink alone vanishes on an indigo warp, light alone on a cream weft).
//
// The page's one orchestrated moment: when a weave comes from the library or a WIF file, the
// cloth weaves in from the top, pick by pick, as a card-colored cover draws down and a fine
// indigo line (the beater) runs ahead of it. Transform only, on the Notch ease, 700ms; with
// reduced motion the new cloth simply shows.

export interface DrawdownCanvasProps {
  draft: Draft;
  /** The drawdown already worked out for the float check. */
  cells: Drawdown;
  cell: number;
  /** Cells to outline: the longest float. */
  outline: CellRect[];
  /** Grows each time a new weave arrives, to weave it in. */
  weaveKey: number;
  label: string;
  className?: string;
}

export function DrawdownCanvas({ draft, cells, cell, outline, weaveKey, label, className }: DrawdownCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let context: CanvasRenderingContext2D | null;
    try {
      context = paint(canvas, renderDrawdown(draft, { cellSize: cell, grid: true }, cells));
    } catch {
      // Too large to draw at this size; the studio picks a size that fits.
      return;
    }
    if (!context || outline.length === 0) return;
    const pen = context;
    const style = getComputedStyle(canvas);
    const ink = style.getPropertyValue("--ink").trim() || "#17181F";
    const light = style.getPropertyValue("--card").trim() || "#F7F7F4";
    // Filled rings rather than strokes, so every line lands on whole pixels and stays crisp.
    const ring = (x: number, y: number, w: number, h: number, width: number, color: string) => {
      pen.fillStyle = color;
      pen.fillRect(x, y, w, width);
      pen.fillRect(x, y + h - width, w, width);
      pen.fillRect(x, y, width, h);
      pen.fillRect(x + w - width, y, width, h);
    };
    // The engine's grid: the line before end n is the pixel column n x (cell + 1), the cells
    // sit between the lines.
    const step = cell + 1;
    for (const rect of outline) {
      const x0 = rect.end * step;
      const y0 = rect.pick * step;
      const x1 = (rect.end + rect.ends) * step;
      const y1 = (rect.pick + rect.picks) * step;
      // Ink over the grid line and the pixel outside it, then light on the run's own edge.
      ring(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3, 2, ink);
      if (cell > 2) ring(x0 + 1, y0 + 1, x1 - x0 - 1, y1 - y0 - 1, 1, light);
    }
  }, [draft, cells, cell, outline]);

  useGSAP(
    () => {
      if (weaveKey === 0) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        const height = wrapRef.current?.offsetHeight ?? 0;
        gsap
          .timeline({ defaults: { duration: DURATION.slow } })
          .fromTo(coverRef.current, { scaleY: 1, autoAlpha: 1 }, { scaleY: 0, transformOrigin: "50% 100%" })
          .fromTo(lineRef.current, { y: 0, autoAlpha: 1 }, { y: height, autoAlpha: 0 }, 0);
      });
      return () => mm.revert();
    },
    { dependencies: [weaveKey], scope: wrapRef, revertOnUpdate: true },
  );

  return (
    <div ref={wrapRef} className={cx("relative w-max overflow-hidden", className)}>
      <canvas ref={canvasRef} role="img" aria-label={label} className="block [image-rendering:pixelated]" />
      <div ref={coverRef} aria-hidden="true" className="pointer-events-none invisible absolute inset-0 bg-card" />
      <div
        ref={lineRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute inset-x-0 top-0 h-0.5 bg-indigo"
      />
    </div>
  );
}
