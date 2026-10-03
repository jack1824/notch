import type { CutoutModel } from "./assets";
import type { CutoutFailureKind } from "./failure";
import type { CutoutStep } from "./progress";

// The messages between the page (./client.ts) and the cut-out worker (./cutout.worker.ts).

/** Page to worker: remove the background of this picture. */
export interface CutoutJob {
  type: "cut";
  id: number;
  /** The stored picture, same origin (/api/files/...). */
  src: string;
  model: CutoutModel;
  /** The longest side to work at, and of the result. */
  edge: number;
}

/** Page to worker: skip this one if it has not started. */
export interface CutoutCancel {
  type: "cancel";
  id: number;
}

export type CutoutRequest = CutoutJob | CutoutCancel;

/**
 * Worker to page. News about the tool's load names no job (one load serves every job waiting
 * on it); the rest name the job they answer.
 */
export type CutoutMessage =
  /** The tool's first load: the bytes it needs in all, and whether this browser has them all already. */
  | { type: "model"; model: CutoutModel; bytes: number; cached: boolean }
  /** Bytes downloaded (or read from the cache) so far. */
  | { type: "download"; loaded: number }
  | { type: "step"; id: number; step: CutoutStep }
  /** The cut-out, transferred: a WebP (or a PNG where the browser cannot write WebP). */
  | { type: "result"; id: number; image: ArrayBuffer; mime: string; width: number; height: number; inferenceMs: number }
  | { type: "error"; id: number; kind: CutoutFailureKind; stage: "load" | "run"; message: string };
