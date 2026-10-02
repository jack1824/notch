// The ONNX Runtime files the depth model runs on (docs/SCREENS.md §9): the WebAssembly
// runtime and its JavaScript loader. Transformers.js fetches them from jsDelivr the first
// time and keeps them in its browser cache, beside the model. The depth worker fetches them
// itself first (./depth.worker.ts), so that:
//
// - their download counts in the size and progress the student sees (about 5.6 MB more on
//   top of the model, the first time only);
// - each file is checked against the SHA-256 of the copy installed with the library before
//   it runs. A file the CDN changed never runs; one already cached is checked again.
//
// The table is the exact build Transformers.js 4.3.0 ships with. runtime.test.ts hashes the
// installed files, so an upgrade that changes them fails the tests until this is updated.

export const RUNTIME_VERSION = "1.31.0-dev.20260914-8d85527a0";

/** Where the library fetches the runtime from (its default, built from the runtime's version). */
export const RUNTIME_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${RUNTIME_VERSION}/dist/`;

export interface RuntimeFile {
  name: string;
  /** Its size as stored, in bytes. */
  bytes: number;
  /** Its size over the network, brotli compressed as jsDelivr sends it (measured 2026-10-02). */
  transferBytes: number;
  /** Hex SHA-256 of the file. */
  sha256: string;
}

function file(name: string, bytes: number, transferBytes: number, sha256: string): RuntimeFile {
  return { name, bytes, transferBytes, sha256 };
}

/**
 * The asyncify build runs both WebGPU and the CPU path; Safari before 26 without WebGPU gets
 * the plain build (the library's own choice, which the worker follows by reading the paths
 * the library set).
 */
export const RUNTIME_FILES: readonly RuntimeFile[] = [
  file(
    "ort-wasm-simd-threaded.asyncify.wasm",
    26_861_777,
    5_547_312,
    "49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082",
  ),
  file(
    "ort-wasm-simd-threaded.asyncify.mjs",
    53_057,
    19_524,
    "0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611",
  ),
  file("ort-wasm-simd-threaded.wasm", 14_264_838, 3_083_355, "06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3"),
  file("ort-wasm-simd-threaded.mjs", 24_381, 9_338, "c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f"),
];

/** The pinned file at a runtime URL, or null for any other address (another version or host). */
export function runtimeFileAt(url: string): RuntimeFile | null {
  if (!url.startsWith(RUNTIME_BASE)) return null;
  const name = url.slice(RUNTIME_BASE.length);
  return RUNTIME_FILES.find((candidate) => candidate.name === name) ?? null;
}

/** What a set of runtime files costs to download, in bytes over the network. */
export function runtimeTransferBytes(files: readonly RuntimeFile[]): number {
  return files.reduce((sum, entry) => sum + entry.transferBytes, 0);
}

/**
 * Network bytes so far for a file of which `decoded` bytes have arrived. The browser hands
 * over the file uncompressed, so the share that arrived is scaled to its compressed size.
 */
export function transferSoFar(entry: RuntimeFile, decoded: number): number {
  if (!(decoded > 0)) return 0;
  return Math.round(entry.transferBytes * Math.min(1, decoded / entry.bytes));
}

/** Hex of a digest, as `sha256` holds it. */
export function hex(digest: ArrayBuffer): string {
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
