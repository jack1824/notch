// Why the depth could not be found, and what the source pane says about it (docs/SCREENS.md
// §9). The worker and its client tag each failure with a kind, so a dropped connection, a
// phone out of memory and a browser that cannot run the model each get the right sentence,
// and "Try again" shows only when trying again can help.

export type DepthFailureKind =
  /** The model or its runtime did not download (or did not match its pinned hash). */
  | "network"
  /** The worker ran out of memory, or stopped without a word (on phones, nearly always memory). */
  | "memory"
  /** This browser lacks what the depth needs (module workers, OffscreenCanvas). */
  | "unsupported"
  /** The model loaded but could not start or run. */
  | "failed";

export const DEPTH_FAILURE_KINDS: readonly DepthFailureKind[] = ["network", "memory", "unsupported", "failed"];

const MEMORY = /out of memory|could not allocate|allocation failed|cannot allocate|insufficient memory|OOM/i;
const NETWORK = /fetch|network|connection|could not locate file|load failed|status|offline|timed? ?out/i;

/**
 * The kind of a failure in the worker: while the model loads (`load`) or while it measures a
 * photo (`run`). Memory first, since running out of it can happen at either step.
 */
export function classifyDepthFailure(stage: "load" | "run", message: string, online = true): DepthFailureKind {
  if (MEMORY.test(message)) return "memory";
  if (stage === "load" && (!online || NETWORK.test(message))) return "network";
  return "failed";
}

export interface DepthFailureCopy {
  message: string;
  /** Whether "Try again" can help: not when the browser cannot do it at all. */
  canRetry: boolean;
}

/** The sentence the source pane shows for a failure. */
export function depthFailureCopy(kind: DepthFailureKind): DepthFailureCopy {
  switch (kind) {
    case "network":
      return { message: "The depth model did not download. Check your connection and try again.", canRetry: true };
    case "memory":
      return {
        message: "Finding the depth stopped. This device may be low on memory: close other tabs or apps, then try again.",
        canRetry: true,
      };
    case "unsupported":
      return { message: "This browser cannot find depth in a photo. Try a recent Chrome, Edge or Safari.", canRetry: false };
    case "failed":
      return { message: "The depth could not be found. Try again, or choose another photo.", canRetry: true };
  }
}

/** A tagged failure, as the depth client rejects with. */
export class DepthError extends Error {
  readonly kind: DepthFailureKind;

  constructor(kind: DepthFailureKind, message: string) {
    super(message);
    this.name = "DepthError";
    this.kind = kind;
  }
}

/** The kind of anything the depth client rejected with (an untagged error counts as "failed"). */
export function failureKindOf(error: unknown): DepthFailureKind {
  return error instanceof DepthError ? error.kind : "failed";
}
