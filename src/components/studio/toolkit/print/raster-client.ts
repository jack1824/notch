import { renderRaster, type RasterJob, type RasterJobMessage, type RasterReply } from "./raster";

// Runs a print file job (./raster.ts) in a worker, and on the main thread where a worker
// cannot draw (an older Safari without OffscreenCanvas). The job's image is turned into an
// ImageBitmap for the worker. Aborting the signal ends the worker at once.

export class RasterError extends Error {}

async function bitmapOf(source: CanvasImageSource): Promise<ImageBitmap> {
  return createImageBitmap(source as ImageBitmapSource);
}

function onMainThread(job: RasterJob, onProgress: (done: number) => void, signal?: AbortSignal): Promise<Blob> {
  return renderRaster(
    job,
    (width, height) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    },
    onProgress,
    () => signal?.aborted ?? false,
  );
}

/** Makes the file. Rejects with an AbortError when stopped, and a RasterError when the browser could not draw it. */
export async function makeRaster(
  job: RasterJob,
  options: { onProgress?: (done: number) => void; signal?: AbortSignal } = {},
): Promise<Blob> {
  const { onProgress = () => {}, signal } = options;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return onMainThread(job, onProgress, signal);

  const message: RasterJobMessage = {
    ...job,
    tile:
      job.tile.kind === "motif"
        ? { kind: "motif", motif: await bitmapOf(job.tile.motif), motifSize: job.tile.motifSize, spec: job.tile.spec }
        : { kind: "file", image: await bitmapOf(job.tile.image) },
  };
  const transfer = [message.tile.kind === "motif" ? message.tile.motif : message.tile.image];

  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL("./raster.worker.ts", import.meta.url), { type: "module" });
    const stop = () => {
      worker.terminate();
      reject(new DOMException("The export was stopped.", "AbortError"));
    };
    if (signal?.aborted) {
      stop();
      return;
    }
    signal?.addEventListener("abort", stop, { once: true });
    const finish = () => {
      signal?.removeEventListener("abort", stop);
      worker.terminate();
    };
    worker.onmessage = (event: MessageEvent<RasterReply>) => {
      const reply = event.data;
      if (reply.type === "progress") onProgress(reply.done);
      else if (reply.type === "done") {
        finish();
        resolve(reply.blob);
      } else {
        finish();
        if (reply.message === "no-offscreen") onMainThread(job, onProgress, signal).then(resolve, reject);
        else reject(new RasterError(reply.message));
      }
    };
    worker.onerror = () => {
      finish();
      // A worker that cannot start (a blocked module worker): draw on this thread instead.
      onMainThread(job, onProgress, signal).then(resolve, reject);
    };
    worker.postMessage(message, transfer);
  });
}

/** Saves a file through the browser's own download. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** "3.4 MB", "820 KB". */
export function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
