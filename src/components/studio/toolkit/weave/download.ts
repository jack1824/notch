import type { RgbaImage } from "@/lib/weave";

// Browser helpers for the Weave Draft Studio's files: the engine draws the pixels and writes
// the WIF text (src/lib/weave), these turn them into a file the browser saves. Call them from
// event handlers only.

/** The engine's RGBA pixels as a PNG. */
export function pngOf(image: RgbaImage): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new Error("No 2D canvas"));
  context.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The PNG could not be made"))), "image/png");
  });
}

/** Saves a file to the student's downloads under `name`. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  // The download has started by now; the address can go.
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Paints pixels onto a canvas already on the page, sized to them. */
export function paint(canvas: HTMLCanvasElement, image: RgbaImage): CanvasRenderingContext2D | null {
  if (canvas.width !== image.width) canvas.width = image.width;
  if (canvas.height !== image.height) canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  return context;
}
