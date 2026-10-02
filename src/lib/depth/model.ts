// The depth model for the motion ad (docs/SCREENS.md §9): Depth Anything V2 Small, as ONNX
// weights for Transformers.js. It runs in the browser, in a Web Worker (./depth.worker.ts),
// on the GPU through WebGPU where the browser has it, else on the CPU through WebAssembly.
// The library keeps the files in the browser's cache, so the download happens once.
//
// Checked on the Hugging Face hub (2026-10-02): onnx-community/depth-anything-v2-small-ONNX
// is the current repo (the older onnx-community/depth-anything-v2-small and
// Xenova/depth-anything-small-hf point to it), Apache 2.0, with external-data weights. The
// revision is pinned so the files, their size and the cache key never change under us.

export const DEPTH_MODEL_ID = "onnx-community/depth-anything-v2-small-ONNX";
export const DEPTH_MODEL_REVISION = "c3b67641fd837b2368757101311e5d21e511441e";

export type DepthDevice = "webgpu" | "wasm";

export interface DepthVariant {
  device: DepthDevice;
  /** The Transformers.js dtype. */
  dtype: "fp16" | "q8";
  /** The model files this variant downloads, in the repo. */
  files: readonly string[];
  /** Their total size in bytes, from the hub. */
  bytes: number;
}

/** The small config files every variant reads first, in bytes. */
const CONFIG_BYTES = 1021 + 461;

/**
 * WebGPU runs the half-precision weights (50.6 MB; the GPU needs shader-f16). WebAssembly
 * runs the 8-bit weights (38.6 MB), the library's default there, and much faster on a CPU.
 */
export const DEPTH_VARIANTS: Record<DepthDevice, DepthVariant> = {
  webgpu: {
    device: "webgpu",
    dtype: "fp16",
    files: ["onnx/model_fp16.onnx", "onnx/model_fp16.onnx_data"],
    bytes: CONFIG_BYTES + 180_471 + 50_392_064,
  },
  wasm: {
    device: "wasm",
    dtype: "q8",
    files: ["onnx/model_quantized.onnx", "onnx/model_quantized.onnx_data"],
    bytes: CONFIG_BYTES + 162_005 + 38_414_848,
  },
};

/** WebGPU when the browser offers a GPU adapter with half floats, else WebAssembly. */
export function chooseVariant(gpu: { adapter: boolean; f16: boolean }): DepthVariant {
  return gpu.adapter && gpu.f16 ? DEPTH_VARIANTS.webgpu : DEPTH_VARIANTS.wasm;
}

/** Where the library fetches a model file from, which is also its key in the browser cache. */
export function modelFileUrl(file: string): string {
  return `https://huggingface.co/${DEPTH_MODEL_ID}/resolve/${DEPTH_MODEL_REVISION}/${file}`;
}

/** The download so far, 0 to 1, of `total` bytes (a variant's size). */
export function downloadShare(loaded: number, total: number): number {
  if (!(loaded > 0) || !(total > 0)) return 0;
  return Math.min(1, loaded / total);
}

/**
 * The longest side of the picture the model is given. It works at 518px whatever it gets,
 * so a larger picture only costs time; the depth map comes back this size.
 */
export const DEPTH_INPUT_MAX = 768;

/** A size scaled down (never up) to fit `max` on its longest side, in whole pixels. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > max)) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
