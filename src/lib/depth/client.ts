import "client-only";

import { DepthError } from "./failure";
import { DEPTH_INPUT_MAX, fitWithin, type DepthDevice } from "./model";
import type { DepthEstimate, DepthMessage, DepthRequest } from "./protocol";

// The page's side of the depth worker (./depth.worker.ts). One client per tool: it starts
// the worker for a photo, sends it the photo's pixels and passes the worker's news back
// (the download and its size, measuring). A newer photo cancels an older one that is still
// waiting. The model's load is news for every photo waiting on it, including one chosen
// halfway through the download, which picks the progress up where it is.
//
// The worker ends once it has no photo left to measure, freeing the model's memory for the
// 3D preview and the recording (phones have little to spare); the browser cache keeps the
// files, so the next photo loads the model from there. dispose() ends it for good.
//
// Failures are DepthErrors tagged with their kind (./failure.ts).

export type DepthStatus =
  /** Getting the model: `bytes` to download in all, `loaded` so far (from the cache when `cached`). */
  | { phase: "model"; device: DepthDevice; bytes: number; loaded: number; cached: boolean }
  | { phase: "compute" };

type ModelStatus = Extract<DepthStatus, { phase: "model" }>;

export interface DepthMap {
  /** One byte per pixel, lighter is closer. */
  data: Uint8Array;
  width: number;
  height: number;
  device: DepthDevice;
}

interface Pending {
  resolve: (map: DepthMap) => void;
  reject: (error: unknown) => void;
  onStatus: (status: DepthStatus) => void;
}

/** The pixels of a picture, scaled to fit DEPTH_INPUT_MAX, for the model. */
function pixelsOf(source: ImageBitmap): { pixels: ArrayBuffer; width: number; height: number } {
  const { width, height } = fitWithin(source.width, source.height, DEPTH_INPUT_MAX);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No 2D canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  return { pixels: data.buffer as ArrayBuffer, width, height };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class DepthClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  /** The model's load while one is under way, for a photo that joins it. */
  private loading: ModelStatus | null = null;
  /** The worker has the model in memory: a photo sent now is measured next. */
  private warm = false;

  private start(): Worker {
    if (this.worker) return this.worker;
    let worker: Worker;
    try {
      worker = new Worker(new URL("./depth.worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      // No module workers in this browser.
      throw new DepthError("unsupported", messageOf(error));
    }
    worker.addEventListener("message", (event: MessageEvent<DepthMessage>) => this.receive(event.data));
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      // A worker that stops without a word: its script did not load (offline), or, on a
      // phone, it ran out of memory.
      const kind = navigator.onLine ? "memory" : "network";
      this.failAll(new DepthError(kind, event.message || "The depth worker stopped"));
    });
    this.worker = worker;
    return worker;
  }

  private stopWorker() {
    this.worker?.terminate();
    this.worker = null;
    this.loading = null;
    this.warm = false;
  }

  /** Ends the worker once nothing is waiting on it. */
  private releaseIfIdle() {
    if (this.pending.size === 0) this.stopWorker();
  }

  private broadcast(status: DepthStatus) {
    this.pending.forEach((request) => request.onStatus(status));
  }

  private receive(message: DepthMessage) {
    switch (message.type) {
      case "model":
        this.warm = false;
        this.loading = { phase: "model", device: message.device, bytes: message.bytes, loaded: 0, cached: message.cached };
        this.broadcast(this.loading);
        return;
      case "download":
        if (!this.loading) return;
        this.loading = { ...this.loading, loaded: message.loaded };
        this.broadcast(this.loading);
        return;
      case "compute":
        this.loading = null;
        this.warm = true;
        this.pending.get(message.id)?.onStatus({ phase: "compute" });
        return;
      case "result": {
        this.loading = null;
        const request = this.pending.get(message.id);
        this.pending.delete(message.id);
        request?.resolve({
          data: new Uint8Array(message.depth),
          width: message.width,
          height: message.height,
          device: message.device,
        });
        this.releaseIfIdle();
        return;
      }
      case "error": {
        this.loading = null;
        const request = this.pending.get(message.id);
        this.pending.delete(message.id);
        request?.reject(new DepthError(message.kind, message.message));
        this.releaseIfIdle();
        return;
      }
    }
  }

  private failAll(error: DepthError) {
    const waiting = [...this.pending.values()];
    this.pending.clear();
    // A worker that failed to start or crashed is not reused.
    this.stopWorker();
    waiting.forEach((request) => request.reject(error));
  }

  /** Drops a request a newer photo replaced: the worker skips it if it has not started measuring. */
  private cancel(id: number, reason: unknown) {
    const request = this.pending.get(id);
    if (!request) return;
    this.pending.delete(id);
    const message: DepthRequest = { type: "cancel", id };
    this.worker?.postMessage(message);
    request.reject(reason);
  }

  /**
   * The depth map of a picture. The first photo downloads the model (or reads it from the
   * cache). Aborting `signal` cancels it; the promise then rejects with the signal's reason.
   */
  estimate(source: ImageBitmap, onStatus: (status: DepthStatus) => void, signal?: AbortSignal): Promise<DepthMap> {
    return new Promise<DepthMap>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      let request: DepthEstimate;
      let worker: Worker;
      try {
        const { pixels, width, height } = pixelsOf(source);
        request = { type: "estimate", id: this.nextId++, pixels, width, height };
      } catch (error) {
        // No OffscreenCanvas (older Safari).
        reject(new DepthError("unsupported", messageOf(error)));
        return;
      }
      try {
        worker = this.start();
      } catch (error) {
        reject(error);
        return;
      }
      const { id } = request;
      this.pending.set(id, { resolve, reject, onStatus });
      // Joining a load under way: show it from where it is. After a measured photo: next up.
      if (this.loading) onStatus(this.loading);
      else if (this.warm) onStatus({ phase: "compute" });
      signal?.addEventListener("abort", () => this.cancel(id, signal.reason), { once: true });
      try {
        worker.postMessage(request, [request.pixels]);
      } catch (error) {
        this.pending.delete(id);
        reject(new DepthError("failed", messageOf(error)));
        this.releaseIfIdle();
      }
    });
  }

  /** Ends the worker and drops every request still waiting (their promises never settle). */
  dispose() {
    this.pending.clear();
    this.stopWorker();
  }
}
