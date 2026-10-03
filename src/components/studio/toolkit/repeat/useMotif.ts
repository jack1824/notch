"use client";

import { useEffect, useState } from "react";
import type { Hex, PaletteColor } from "@/lib/types";
import { drawSampleMotif, sampleColors, SAMPLE_SIZE } from "./sample-motif";

// Loads the motif the Repeat Maker tiles: a stored picture (same site, so its pixels can be
// read for the print check), a file the student just chose (shown at once from this browser
// while it uploads), or, for a picture without a file, the drawn sample (./sample-motif.ts).
// Each motif loads once; the state is keyed by what was asked for, so a slower older load
// never replaces a newer choice.

export interface MotifSource {
  /** The item's id, or "upload:<n>" for a file that is still uploading. */
  key: string;
  /** The stored picture, or null for one without a file. */
  src: string | null;
  /** A chosen file, shown from this browser. */
  file?: File;
  label: string;
  palette: PaletteColor[];
}

export interface LoadedMotif {
  key: string;
  image: CanvasImageSource;
  width: number;
  height: number;
  /** The drawn stand-in, not the student's picture. */
  sample: boolean;
  label: string;
  /** An address the motif pane can show it from (for the sample, a drawing of it). */
  previewSrc: string;
  /** MIME type of the source file ("image/png", "image/jpeg", …), or "image/png" for drawn samples. */
  fileType: string;
}

export type MotifState =
  | { phase: "none" }
  /** `previous` is the motif shown before, kept on screen while the new one opens. */
  | { phase: "loading"; key: string; previous: LoadedMotif | null }
  | { phase: "ready"; motif: LoadedMotif }
  | { phase: "error"; key: string; message: string };

type Loaded = { request: string; motif: LoadedMotif } | { request: string; error: string };

const UNREADABLE = "This browser could not open that picture. Choose another, or upload it as a PNG or JPEG.";

function inferMimeFromUrl(url: string | null): string {
  if (!url) return "image/png";
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  if (ext === "avif") return "image/avif";
  if (ext === "gif") return "image/gif";
  return "image/png";
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("empty");
  return image;
}

export function useMotif(source: MotifSource | null, background: Hex): MotifState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const sample = source !== null && source.src === null && !source.file;
  const key = source?.key ?? null;
  const src = source?.src ?? null;
  const file = source?.file ?? null;
  const label = source?.label ?? "";
  // The sample's centre is the background, so it is drawn again when the background or the
  // picture's colors change. A stored or chosen picture never depends on them: it loads once.
  const sampleBackground = sample ? background : null;
  const paletteKey = sample ? (source?.palette.map((color) => color.hex).join(",") ?? "") : null;
  const request = key === null ? null : sample ? `${key}|sample|${sampleBackground}|${paletteKey}` : `${key}|${src ?? ""}`;

  useEffect(() => {
    if (request === null || key === null) return;
    let current = true;
    let objectUrl: string | null = null;
    const done = (value: Loaded) => {
      if (current) setLoaded(value);
    };
    if (sample && sampleBackground !== null) {
      const palette = paletteKey ? paletteKey.split(",").map((hex) => ({ name: "", hex })) : [];
      // Drawn after this render, like a loaded picture.
      void Promise.resolve().then(() => {
        const canvas = drawSampleMotif(sampleColors(palette, sampleBackground));
        done({
          request,
          motif: {
            key,
            image: canvas,
            width: SAMPLE_SIZE,
            height: SAMPLE_SIZE,
            sample: true,
            label,
            previewSrc: canvas.toDataURL("image/png"),
            fileType: "image/png",
          },
        });
      });
    } else {
      const address = file ? (objectUrl = URL.createObjectURL(file)) : src;
      if (address) {
        void loadImage(address).then(
          (image) =>
            done({
              request,
              motif: {
                key,
                image,
                width: image.naturalWidth,
                height: image.naturalHeight,
                sample: false,
                label,
                previewSrc: address,
                // File upload: use the File's MIME type. Stored picture: infer from URL extension.
                fileType: file?.type ?? inferMimeFromUrl(src ?? address),
              },
            }),
          () => done({ request, error: UNREADABLE }),
        );
      }
    }
    return () => {
      current = false;
      // A chosen file's address stays valid a while after it is replaced, for the picture still showing it.
      if (objectUrl) {
        const url = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    };
  }, [request, key, sample, src, file, label, sampleBackground, paletteKey]);

  if (key === null || request === null) return { phase: "none" };
  if (loaded?.request !== request) return { phase: "loading", key, previous: loaded && "motif" in loaded ? loaded.motif : null };
  return "motif" in loaded ? { phase: "ready", motif: loaded.motif } : { phase: "error", key, message: loaded.error };
}
