"use client";

import { useEffect, useState } from "react";
import { countPrintColors, type PrintColors } from "@/lib/preflight";
import { analyzeTileFile, type TileFileAnalysis } from "@/lib/repeat";

// Opens the file Print Studio checks (docs/SCREENS.md §26) and reads what the checks need from
// its pixels: the image itself, its real pixel size, its pixels at up to 16 megapixels for
// the edge check (the engine reads only the edges), the tile-file facts (transparent borders,
// several copies saved instead of one, analyzeTileFile) and whether any pixel is see-through.
// The ink count for screen printing is slow on a large file, so it runs only when asked
// (countInks). Each file is read once; a newer choice wins over a slower older one.

/** The most pixels read for the checks: a 4,000 x 4,000 tile at its full size. */
const MAX_READ_PIXELS = 16_000_000;

export interface PrintSource {
  key: string;
  image: HTMLImageElement;
  /** The file's own pixel size. */
  width: number;
  height: number;
  /** The pixels the checks read (the file, or a copy scaled to MAX_READ_PIXELS). */
  pixels: ImageData | null;
  /** analyzeTileFile, in the file's own pixels. */
  facts: TileFileAnalysis | null;
  /** True when some pixels are see-through: they print as the base cloth. */
  transparent: boolean;
}

export type PrintSourceState =
  | { phase: "none" }
  | { phase: "loading"; key: string }
  | { phase: "ready"; source: PrintSource }
  | { phase: "error"; key: string; message: string };

type Loaded = { request: string; source: PrintSource } | { request: string; error: string };

async function open(address: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  image.src = address;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("empty");
  return image;
}

function read(image: HTMLImageElement): ImageData | null {
  const scale = Math.min(1, Math.sqrt(MAX_READ_PIXELS / (image.naturalWidth * image.naturalHeight)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  try {
    return context.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    // Another site's picture without CORS: the checks say they could not read it.
    return null;
  }
}

function seeThrough(pixels: ImageData): boolean {
  const { data } = pixels;
  // Every fourth pixel is plenty to find a transparent area.
  for (let i = 3; i < data.length; i += 16) if (data[i] < 250) return true;
  return false;
}

export function usePrintSource(key: string | null, address: string | null): PrintSourceState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const request = key && address ? `${key}|${address}` : null;

  useEffect(() => {
    if (!request || !key || !address) return;
    let current = true;
    void open(address).then(
      (image) => {
        if (!current) return;
        const pixels = read(image);
        let facts: TileFileAnalysis | null = null;
        if (pixels) {
          try {
            const analysis = analyzeTileFile(pixels);
            const scaleX = image.naturalWidth / pixels.width;
            const scaleY = image.naturalHeight / pixels.height;
            const edges = analysis.transparentEdgePx;
            facts = {
              ...analysis,
              widthPx: image.naturalWidth,
              heightPx: image.naturalHeight,
              transparentEdgePx: {
                top: Math.round(edges.top * scaleY),
                right: Math.round(edges.right * scaleX),
                bottom: Math.round(edges.bottom * scaleY),
                left: Math.round(edges.left * scaleX),
              },
            };
          } catch {
            facts = null;
          }
        }
        setLoaded({
          request,
          source: {
            key,
            image,
            width: image.naturalWidth,
            height: image.naturalHeight,
            pixels,
            facts,
            transparent: pixels ? seeThrough(pixels) : false,
          },
        });
      },
      () => {
        if (current)
          setLoaded({ request, error: "This browser could not open that file. Choose another, or save it again as a PNG." });
      },
    );
    return () => {
      current = false;
    };
  }, [request, key, address]);

  if (!request || !key) return { phase: "none" };
  if (loaded?.request !== request) return { phase: "loading", key };
  return "source" in loaded ? { phase: "ready", source: loaded.source } : { phase: "error", key, message: loaded.error };
}

/** Counts the inks for screen printing, once per file, after the page has drawn. */
export function useInkCount(source: PrintSource | null, wanted: boolean): PrintColors | null {
  const [counted, setCounted] = useState<{ key: string; colors: PrintColors | null } | null>(null);
  const key = source?.key ?? null;
  useEffect(() => {
    if (!wanted || !source || !source.pixels) return;
    let current = true;
    const pixels = source.pixels;
    const timer = window.setTimeout(() => {
      let colors: PrintColors | null = null;
      try {
        colors = countPrintColors(pixels);
      } catch {
        colors = null;
      }
      if (current) setCounted({ key: source.key, colors });
    }, 30);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [wanted, source]);
  return wanted && counted && counted.key === key ? counted.colors : null;
}
