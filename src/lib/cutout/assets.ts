// Where background removal gets its files (docs/plans/round3/m7.md, Part B), pinned.
//
// @imgly/background-removal 1.7.0 runs in the browser (./cutout.worker.ts). It downloads the
// ONNX Runtime (WebAssembly and its loader) and the model from IMG.LY's data CDN: first a
// manifest, resources.json, then each file in chunks of 4 MiB. The worker fetches every one
// of them itself and checks it before the library sees it:
//
// - resources.json against the SHA-256 of the copy checked on 2026-10-03 (round3/m7-notes.md);
// - each chunk against its own name: the chunks are content addressed, the name IS the
//   SHA-256 of the bytes (checked on aa485cf3..., the runtime's loader).
//
// Anything else under the path, or anything that does not match, is refused, so nothing from
// the CDN runs unchecked (the depth worker's rule). Checked copies are kept in the browser's
// CacheStorage: the download happens once, and a later visit works offline.

export const PUBLIC_PATH = "https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/";

export const RESOURCES_URL = `${PUBLIC_PATH}resources.json`;
export const RESOURCES_SHA256 = "4e2a359d0436f1e55cb0e4e29a1c943f5d86d639ba4f4b5ea874a699b1f742d3";
export const RESOURCES_BYTES = 22_759;

/** The largest chunk the manifest lists (4 MiB): a bigger answer is refused while it streams. */
export const CHUNK_MAX_BYTES = 4 * 1024 * 1024;

/** The CPU runtime: ort-wasm-simd-threaded.wasm (11,819,815) and its loader .mjs (25,539). */
export const RUNTIME_BYTES = 11_845_354;

export type CutoutModel = "isnet_quint8" | "isnet_fp16";

export const MODEL_BYTES: Record<CutoutModel, number> = {
  isnet_quint8: 44_348_940,
  isnet_fp16: 88_152_708,
};

/** The manifest keys the worker needs for a model: the model and the CPU runtime. */
export function resourceKeys(model: CutoutModel): string[] {
  return [`/models/${model}`, "/onnxruntime-web/ort-wasm-simd-threaded.wasm", "/onnxruntime-web/ort-wasm-simd-threaded.mjs"];
}

/** Where the cache keeps the checked copies. */
export const ASSET_CACHE = "notch-cutout-assets";
/** Marks a cached copy the worker checked, with its hash. */
export const CHECKED_HEADER = "x-notch-sha256";

const CHUNK_NAME = /^[0-9a-f]{64}$/;

function urlOf(input: string | URL): string {
  return typeof input === "string" ? input : input.href;
}

/** Whether a request is for one of the background tool's files (anything under the pinned path). */
export function isAssetUrl(input: string | URL): boolean {
  return urlOf(input).startsWith(PUBLIC_PATH);
}

/**
 * The SHA-256 a file under the pinned path must have: the manifest's pinned hash, a chunk's
 * own name. null for anything else under the path, which the worker refuses.
 */
export function expectedHash(input: string | URL): string | null {
  const url = urlOf(input).split(/[?#]/)[0];
  if (!url.startsWith(PUBLIC_PATH)) return null;
  const rest = url.slice(PUBLIC_PATH.length);
  if (rest === "resources.json") return RESOURCES_SHA256;
  return CHUNK_NAME.test(rest) ? rest : null;
}

/** The most bytes a file under the pinned path may have. */
export function maxBytes(input: string | URL): number {
  return expectedHash(input) === RESOURCES_SHA256 ? RESOURCES_BYTES : CHUNK_MAX_BYTES;
}

/** The whole first download for a model: the manifest, the runtime and the weights. */
export function downloadBytes(model: CutoutModel): number {
  return RESOURCES_BYTES + RUNTIME_BYTES + MODEL_BYTES[model];
}

/** The first download in whole MB, as the page says it: 56 or 100. */
export function downloadMegabytes(model: CutoutModel): number {
  return Math.round(downloadBytes(model) / 1_000_000);
}

/** Hex of a digest. */
export function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** One entry of resources.json. */
export interface ResourceEntry {
  size: number;
  mime: string;
  chunks: { name: string; hash: string; offsets: [number, number] }[];
}

/** The chunk addresses a model needs (the model and the runtime), from the manifest. */
export function chunkUrls(manifest: Record<string, ResourceEntry | undefined>, model: CutoutModel): string[] {
  return resourceKeys(model).flatMap((key) => {
    const entry = manifest[key];
    if (!entry) throw new Error(`The background tool's manifest has no ${key}`);
    return entry.chunks.map((chunk) => `${PUBLIC_PATH}${chunk.name}`);
  });
}
