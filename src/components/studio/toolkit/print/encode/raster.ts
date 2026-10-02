// What the banded file writers share (./png.ts, ./tiff.ts): rows go in as RGBA, a band at a
// time, top to bottom, and the finished file comes out as a Blob.

export interface RasterWriterOptions {
  /** Written into the file, so print software opens it at its real size. */
  dpi?: number;
  /** PNG only: keep the alpha channel (transparent parts print as the base cloth). */
  alpha?: boolean;
}

export interface RasterWriter {
  /** Adds `rows` rows of RGBA pixels (the image's width x rows x 4 bytes), in order. */
  write(rgba: Uint8ClampedArray | Uint8Array, rows: number): Promise<void>;
  /** The finished file, once every row is written. */
  finish(): Promise<Blob>;
}

export type RasterFormat = "png" | "tiff";

/** The file name ending and media type of each format. */
export const RASTER_TYPES: Readonly<Record<RasterFormat, { extension: string; mime: string; label: string }>> = {
  png: { extension: "png", mime: "image/png", label: "PNG" },
  tiff: { extension: "tif", mime: "image/tiff", label: "TIFF" },
};
