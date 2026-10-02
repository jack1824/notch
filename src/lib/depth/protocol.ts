import type { DepthFailureKind } from "./failure";
import type { DepthDevice } from "./model";

// The messages between the page (./client.ts) and the depth worker (./depth.worker.ts).

/** Page to worker: find the depth of this picture. */
export interface DepthEstimate {
  type: "estimate";
  id: number;
  /** The picture's pixels, RGBA, at most DEPTH_INPUT_MAX on its longest side. */
  pixels: ArrayBuffer;
  width: number;
  height: number;
}

/** Page to worker: a newer photo replaced this one, so skip it if it has not run yet. */
export interface DepthCancel {
  type: "cancel";
  id: number;
}

export type DepthRequest = DepthEstimate | DepthCancel;

/**
 * Worker to page. News about the model is not about any one photo (one load serves every
 * photo waiting on it), so it names none; the rest name the request they answer.
 */
export type DepthMessage =
  /** The model chosen: where it runs, the download it needs, and whether the browser has it all already. */
  | { type: "model"; device: DepthDevice; bytes: number; cached: boolean }
  /** Downloading (or reading from the cache) the runtime and the model: network bytes so far. */
  | { type: "download"; loaded: number }
  /** The model is in memory and the picture is being measured. */
  | { type: "compute"; id: number }
  /** The depth map, one byte per pixel, lighter is closer, already smoothed for displacement. */
  | { type: "result"; id: number; depth: ArrayBuffer; width: number; height: number; device: DepthDevice }
  | { type: "error"; id: number; kind: DepthFailureKind; message: string };
