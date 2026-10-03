// Why a background could not be removed, and what the page says about it. The worker and its
// client tag each failure with a kind, so a dropped connection, a phone out of memory, a
// photo that does not decode and a browser that cannot do it at all each get the right
// sentence, and "Try again" shows only when trying again can help.

export type CutoutFailureKind =
  /** The model or its runtime did not download, or did not match its pinned hash. */
  | "network"
  /** The worker ran out of memory, or stopped without a word (on phones, nearly always memory). */
  | "memory"
  /** This browser lacks what it needs (module workers, OffscreenCanvas, WebAssembly). */
  | "unsupported"
  /** The photo could not be read. */
  | "decode"
  /** Anything else: the model loaded but could not run. */
  | "failed";

export const CUTOUT_FAILURE_KINDS: readonly CutoutFailureKind[] = ["network", "memory", "unsupported", "decode", "failed"];

const MEMORY = /out of memory|could not allocate|allocation failed|cannot allocate|insufficient memory|OOM/i;
const NETWORK = /fetch|network|connection|load failed|status|offline|timed? ?out|pinned build|manifest/i;
const DECODE = /decode|InvalidStateError|source image|not a valid image|unsupported image|Invalid format/i;

/**
 * The kind of a failure in the worker: while the tool loads (`load`) or while it works on a
 * photo (`run`). Memory first, since running out of it can happen at either step.
 */
export function classifyCutoutFailure(stage: "load" | "run", message: string, online = true): CutoutFailureKind {
  if (MEMORY.test(message)) return "memory";
  if (stage === "load" && (!online || NETWORK.test(message))) return "network";
  if (stage === "run" && DECODE.test(message)) return "decode";
  return "failed";
}

export interface CutoutFailureCopy {
  message: string;
  /** Whether "Try again" can help: not when the browser cannot do it at all, nor for a bad photo. */
  canRetry: boolean;
}

export function cutoutFailureCopy(kind: CutoutFailureKind): CutoutFailureCopy {
  switch (kind) {
    case "network":
      return { message: "The background tool did not download. Check your connection and try again.", canRetry: true };
    case "memory":
      return {
        message: "Removing the background stopped. This device may be low on memory: close other tabs or apps, then try again.",
        canRetry: true,
      };
    case "unsupported":
      return { message: "This browser cannot remove backgrounds. Try a recent Chrome, Edge or Safari.", canRetry: false };
    case "decode":
      return { message: "That photo could not be read. Try another one.", canRetry: false };
    case "failed":
      return { message: "The background could not be removed. Try again.", canRetry: true };
  }
}

/** A tagged failure, as the cut-out client rejects with. */
export class CutoutError extends Error {
  readonly kind: CutoutFailureKind;

  constructor(kind: CutoutFailureKind, message: string) {
    super(message);
    this.name = "CutoutError";
    this.kind = kind;
  }
}

/** The kind of anything the client rejected with (an untagged error counts as "failed"). */
export function cutoutFailureKindOf(error: unknown): CutoutFailureKind {
  return error instanceof CutoutError ? error.kind : "failed";
}
