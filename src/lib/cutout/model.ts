import type { CutoutModel } from "./assets";

// Which background model a browser runs (docs/plans/round3/DECISIONS.md, M7): the half
// precision model (isnet_fp16, a 100 MB first download) on a desktop or laptop, the 8-bit one
// (isnet_quint8, 56 MB) on a phone or tablet, or wherever the browser says it has little
// memory. Both cut at 1024 px inside; the picture given to them is scaled to inputEdge, which
// is also the size of the saved cut-out.

export interface DeviceFacts {
  /** A touch screen is the main pointer: (pointer: coarse). */
  coarsePointer: boolean;
  /** navigator.deviceMemory in GB, where the browser tells it (Chrome); undefined elsewhere. */
  deviceMemory?: number;
}

export function chooseCutoutModel({ coarsePointer, deviceMemory }: DeviceFacts): CutoutModel {
  if (coarsePointer) return "isnet_quint8";
  if (typeof deviceMemory === "number" && deviceMemory < 8) return "isnet_quint8";
  return "isnet_fp16";
}

/** The longest side of the picture given to the model, and of the cut-out saved. */
export function inputEdge(model: CutoutModel): number {
  return model === "isnet_fp16" ? 2048 : 1600;
}

/** The model for this browser, read from the page. */
export function browserCutoutModel(): CutoutModel {
  if (typeof window === "undefined") return "isnet_fp16";
  const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return chooseCutoutModel({ coarsePointer, deviceMemory });
}

/** A picture's size scaled to fit `max` on its longest side (never enlarged). */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > max)) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
