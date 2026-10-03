// How far along one photo is, 0 to 1, for its progress tape. The library says when each step
// starts (decode, inference, mask, encode) but nothing while the model runs, which is most of
// the time; that part eases towards 0.80 over the time the last photo took (or 6 s), so the
// tape moves honestly and never claims to be done before it is.

export type CutoutStep = "decode" | "inference" | "mask" | "encode";

export type CutoutPhase = CutoutStep | "saving" | "done";

/** The inference time to expect before one has been measured on this device. */
export const DEFAULT_INFERENCE_MS = 6000;

export function jobShare(phase: CutoutPhase, elapsedMs = 0, expectedMs = DEFAULT_INFERENCE_MS): number {
  switch (phase) {
    case "decode":
      return 0.05;
    case "inference": {
      const span = expectedMs > 0 ? expectedMs : DEFAULT_INFERENCE_MS;
      const t = Math.min(1, Math.max(0, elapsedMs) / span);
      // Ease out: quick at first, slowing as it nears the cap.
      return 0.1 + 0.7 * (1 - (1 - t) * (1 - t));
    }
    case "mask":
      return 0.85;
    case "encode":
      return 0.92;
    case "saving":
      return 0.96;
    case "done":
      return 1;
  }
}

/** A step key from the library's progress callback ("compute:inference"), or null. */
export function stepOf(key: string): CutoutStep | null {
  const match = /^compute:(decode|inference|mask|encode)$/.exec(key);
  return match ? (match[1] as CutoutStep) : null;
}
