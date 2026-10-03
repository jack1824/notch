import "client-only";

import type { CutoutModel } from "./assets";
import { CutoutError } from "./failure";
import { browserCutoutModel, inputEdge } from "./model";
import type { CutoutStep } from "./progress";
import type { CutoutJob, CutoutMessage, CutoutRequest } from "./protocol";

// The page's side of the cut-out worker (./cutout.worker.ts). One client per screen: it starts
// the worker for the first photo, sends it each photo's address and passes the worker's news
// back (the tool's download and its size, each photo's steps). The tool's load is news for
// every photo waiting on it, including one queued halfway through the download, which picks
// the progress up where it is.
//
// The worker ends once it has no photo left, freeing the model's memory (phones have little
// to spare); the browser's cache keeps the files, so the next photo loads them from there. A
// worker whose load failed is ended too: the library would keep the failure. dispose() ends
// it for good.

export type CutoutStatus =
  /** Getting the tool: `bytes` in all, `loaded` so far (from this browser's cache when `cached`). */
  | { phase: "model"; model: CutoutModel; bytes: number; loaded: number; cached: boolean }
  /** Working on the photo, from the step that started (the inference reports nothing while it runs). */
  | { phase: "step"; step: CutoutStep; at: number };

type ModelStatus = Extract<CutoutStatus, { phase: "model" }>;

export interface Cutout {
  blob: Blob;
  width: number;
  height: number;
  /** How long the model took, to pace the next photo's progress. */
  inferenceMs: number;
}

interface Pending {
  resolve: (cutout: Cutout) => void;
  reject: (error: unknown) => void;
  onStatus: (status: CutoutStatus) => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Why this browser cannot remove backgrounds, or null when it can. */
export function cutoutUnsupported(): string | null {
  if (typeof window === "undefined") return "Not in a browser";
  if (typeof Worker === "undefined") return "No Web Workers";
  if (typeof OffscreenCanvas === "undefined") return "No OffscreenCanvas";
  if (typeof WebAssembly === "undefined") return "No WebAssembly";
  if (typeof createImageBitmap === "undefined") return "No createImageBitmap";
  return null;
}

export class CutoutClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private loading: ModelStatus | null = null;
  readonly model: CutoutModel;

  constructor(model: CutoutModel = browserCutoutModel()) {
    this.model = model;
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const missing = cutoutUnsupported();
    if (missing) throw new CutoutError("unsupported", missing);
    let worker: Worker;
    try {
      worker = new Worker(new URL("./cutout.worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      throw new CutoutError("unsupported", messageOf(error));
    }
    worker.addEventListener("message", (event: MessageEvent<CutoutMessage>) => this.receive(event.data));
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      // A worker that stops without a word: its script did not load (offline), or it ran out of memory.
      const kind = navigator.onLine ? "memory" : "network";
      this.failAll(new CutoutError(kind, event.message || "The background worker stopped"));
    });
    this.worker = worker;
    return worker;
  }

  private stopWorker() {
    this.worker?.terminate();
    this.worker = null;
    this.loading = null;
  }

  private releaseIfIdle() {
    if (this.pending.size === 0) this.stopWorker();
  }

  private broadcast(status: CutoutStatus) {
    this.pending.forEach((request) => request.onStatus(status));
  }

  private receive(message: CutoutMessage) {
    switch (message.type) {
      case "model":
        this.loading = { phase: "model", model: message.model, bytes: message.bytes, loaded: 0, cached: message.cached };
        this.broadcast(this.loading);
        return;
      case "download":
        if (!this.loading) return;
        this.loading = { ...this.loading, loaded: message.loaded };
        this.broadcast(this.loading);
        return;
      case "step":
        this.loading = null;
        this.pending.get(message.id)?.onStatus({ phase: "step", step: message.step, at: performance.now() });
        return;
      case "result": {
        const request = this.pending.get(message.id);
        this.pending.delete(message.id);
        request?.resolve({
          blob: new Blob([message.image], { type: message.mime }),
          width: message.width,
          height: message.height,
          inferenceMs: message.inferenceMs,
        });
        this.releaseIfIdle();
        return;
      }
      case "error": {
        if (message.stage === "load") {
          // The library keeps a failed load: every photo waiting fails with it, and the next starts a new worker.
          this.failAll(new CutoutError(message.kind, message.message));
          return;
        }
        const request = this.pending.get(message.id);
        this.pending.delete(message.id);
        request?.reject(new CutoutError(message.kind, message.message));
        this.releaseIfIdle();
        return;
      }
    }
  }

  private failAll(error: CutoutError) {
    const waiting = [...this.pending.values()];
    this.pending.clear();
    this.stopWorker();
    waiting.forEach((request) => request.reject(error));
  }

  private cancel(id: number, reason: unknown) {
    const request = this.pending.get(id);
    if (!request) return;
    this.pending.delete(id);
    const message: CutoutRequest = { type: "cancel", id };
    this.worker?.postMessage(message);
    request.reject(reason);
    this.releaseIfIdle();
  }

  /**
   * The photo at `src` (a same-origin stored picture) without its background. The first photo
   * loads the tool (downloading it once). Aborting `signal` cancels it; the promise then
   * rejects with the signal's reason.
   */
  cut(src: string, onStatus: (status: CutoutStatus) => void, signal?: AbortSignal): Promise<Cutout> {
    return new Promise<Cutout>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      let worker: Worker;
      try {
        worker = this.start();
      } catch (error) {
        reject(error);
        return;
      }
      const job: CutoutJob = { type: "cut", id: this.nextId++, src, model: this.model, edge: inputEdge(this.model) };
      this.pending.set(job.id, { resolve, reject, onStatus });
      if (this.loading) onStatus(this.loading);
      signal?.addEventListener("abort", () => this.cancel(job.id, signal.reason), { once: true });
      try {
        worker.postMessage(job);
      } catch (error) {
        this.pending.delete(job.id);
        reject(new CutoutError("failed", messageOf(error)));
        this.releaseIfIdle();
      }
    });
  }

  /** Ends the worker and drops every photo still waiting (their promises never settle). */
  dispose() {
    this.pending.clear();
    this.stopWorker();
  }
}
