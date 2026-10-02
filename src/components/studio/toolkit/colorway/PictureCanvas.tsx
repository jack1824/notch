"use client";

import { useEffect, useRef } from "react";
import { cx } from "@/lib/cx";
import { drawCover } from "./print-pixels";

// A recolored print shown in a box: the canvas fills its box (cover, as the mockup's cards
// crop the print, Colorways.dc.html:49), drawn at the screen's pixel density, and redrawn
// when the box changes size or the picture changes. Decorative: the card's name and colors
// say what it shows.

export interface PictureCanvasProps {
  picture: HTMLCanvasElement | null;
  className?: string;
}

export function PictureCanvas({ picture, className }: PictureCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !picture) return;
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingQuality = "high";
      drawCover(ctx, picture, 0, 0, canvas.width, canvas.height);
    };
    draw();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [picture]);

  return <canvas ref={ref} aria-hidden="true" className={cx("block size-full", className)} />;
}
