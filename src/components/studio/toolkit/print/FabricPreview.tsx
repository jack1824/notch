"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { fabricFit, fabricWidthLabel, formatCm, formatTilesAcross, type RepeatGeometry } from "@/lib/repeat";
import { drawTiles, pixelGeometry } from "../repeat/tile";

// The fabric sample on screen (PrintStudio.dc.html:47-54): a length of the fabric with the file
// in repeat, as the printer will lay it, under a measured line naming the fabric's width
// ("44 inch fabric, 112 cm") and over a mono line saying how the tiles fit ("4 full tiles of
// 28 cm across the width  |  1 m length"). The tiles are placed by the engine (placeTiles),
// the columns of whole tiles marked with the mockup's dashed indigo lines. A see-through
// file shows the unprinted cloth behind it.

/** The unprinted cloth behind a see-through file. */
const BASE_CLOTH = "#F4EFE3";

export interface FabricPreviewProps {
  image: CanvasImageSource | null;
  tileWidthCm: number;
  tileHeightCm: number;
  geometry: RepeatGeometry;
  fabricWidthCm: number;
  lengthM: number;
  className?: string;
}

export function FabricPreview({
  image,
  tileWidthCm,
  tileHeightCm,
  geometry,
  fabricWidthCm,
  lengthM,
  className,
}: FabricPreviewProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const lengthCm = Math.max(10, Math.min(300, lengthM * 100));
  const fit = fabricFit(fabricWidthCm, tileWidthCm);

  useEffect(() => {
    const element = wrap.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!element || width === 0) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const pxPerCm = (width * ratio) / fabricWidthCm;
    const height = Math.round(lengthCm * pxPerCm);
    element.width = Math.round(width * ratio);
    element.height = height;
    const context = element.getContext("2d");
    if (!context) return;
    context.fillStyle = BASE_CLOTH;
    context.fillRect(0, 0, element.width, element.height);
    const tileWidth = tileWidthCm * pxPerCm;
    const tileHeight = tileHeightCm * pxPerCm;
    if (image && tileWidth >= 1 && tileHeight >= 1) {
      try {
        drawTiles(context, image, pixelGeometry(geometry, tileWidth, tileHeight), {
          tileWidth,
          tileHeight,
          areaWidth: element.width,
          areaHeight: element.height,
        });
      } catch {
        // Too many tiles to draw (a tiny tile): the cloth stays plain.
      }
      // Whole tiles across: the mockup's dashed lines.
      context.save();
      context.strokeStyle = getComputedStyle(element).getPropertyValue("--indigo").trim() || "#2E3A87";
      context.globalAlpha = 0.6;
      context.lineWidth = ratio;
      context.setLineDash([4 * ratio, 3 * ratio]);
      for (let x = tileWidth; x < element.width - 0.5; x += tileWidth) {
        context.beginPath();
        context.moveTo(Math.round(x) + 0.5, 0);
        context.lineTo(Math.round(x) + 0.5, element.height);
        context.stroke();
      }
      context.restore();
    }
  }, [image, width, tileWidthCm, tileHeightCm, geometry, fabricWidthCm, lengthCm]);

  const across = fit
    ? fit.fits
      ? `${fit.fullTiles} full ${fit.fullTiles === 1 ? "tile" : "tiles"} of ${formatCm(tileWidthCm)} cm across the width`
      : `${formatTilesAcross(fit.tilesAcross)} tiles of ${formatCm(tileWidthCm)} cm across, a ${Math.round(fit.partialCm)} cm cut-off`
    : "Set a tile size";

  return (
    <figure className={cx("flex w-full max-w-[460px] flex-col items-center gap-2.5", className)}>
      <div className="flex w-full items-center gap-2" aria-hidden="true">
        <span className="h-px flex-1 bg-ink" />
        <span className="font-mono text-12">
          {fabricWidthLabel(fabricWidthCm)} fabric, {formatCm(fabricWidthCm)} cm
        </span>
        <span className="h-px flex-1 bg-ink" />
      </div>
      <div ref={wrap} className="w-full shadow-preview">
        <canvas
          ref={canvas}
          aria-hidden="true"
          className="block w-full"
          style={{ aspectRatio: `${fabricWidthCm} / ${lengthCm}` }}
        />
      </div>
      <figcaption className="text-center font-mono text-12 whitespace-pre-wrap text-ink-2">
        <span className="sr-only">
          {fabricWidthLabel(fabricWidthCm)} fabric, {formatCm(fabricWidthCm)} cm wide.{" "}
        </span>
        {across}
        {"  |  "}
        {formatCm(lengthM)} m length
      </figcaption>
    </figure>
  );
}
