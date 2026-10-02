import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hex, RUNTIME_BASE, RUNTIME_FILES, RUNTIME_VERSION, runtimeFileAt, runtimeTransferBytes, transferSoFar } from "./runtime";

/** The onnxruntime-web that @huggingface/transformers imports (nested, or hoisted). */
function installedRuntime(): string {
  const nested = path.resolve("node_modules/@huggingface/transformers/node_modules/onnxruntime-web");
  return existsSync(nested) ? nested : path.resolve("node_modules/onnxruntime-web");
}

describe("the pinned runtime", () => {
  const root = installedRuntime();

  it("is the version installed with the library", () => {
    const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { version: string };
    expect(pkg.version).toBe(RUNTIME_VERSION);
  });

  it.each(RUNTIME_FILES.map((entry) => [entry.name, entry] as const))("matches the installed %s", (_name, entry) => {
    const bytes = readFileSync(path.join(root, "dist", entry.name));
    expect(bytes.byteLength).toBe(entry.bytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
    // Compressed for the network, so smaller than stored.
    expect(entry.transferBytes).toBeLessThan(entry.bytes);
  });
});

describe("runtimeFileAt", () => {
  it("knows the library's default addresses", () => {
    expect(runtimeFileAt(`${RUNTIME_BASE}ort-wasm-simd-threaded.asyncify.wasm`)?.bytes).toBe(26_861_777);
    expect(runtimeFileAt(`${RUNTIME_BASE}ort-wasm-simd-threaded.mjs`)?.name).toBe("ort-wasm-simd-threaded.mjs");
  });

  it("refuses another version, host or file", () => {
    expect(runtimeFileAt("https://cdn.jsdelivr.net/npm/onnxruntime-web@1.0.0/dist/ort-wasm-simd-threaded.wasm")).toBeNull();
    expect(runtimeFileAt(`https://example.com/npm/onnxruntime-web@${RUNTIME_VERSION}/dist/ort-wasm-simd-threaded.wasm`)).toBeNull();
    expect(runtimeFileAt(`${RUNTIME_BASE}ort.webgpu.min.mjs`)).toBeNull();
    expect(runtimeFileAt(`${RUNTIME_BASE}../evil.wasm`)).toBeNull();
  });
});

describe("download sizes", () => {
  const [wasm, mjs] = RUNTIME_FILES;

  it("adds the network sizes", () => {
    expect(runtimeTransferBytes([wasm, mjs])).toBe(5_547_312 + 19_524);
    expect(runtimeTransferBytes([])).toBe(0);
  });

  it("scales the uncompressed bytes that arrived to the network size", () => {
    expect(transferSoFar(wasm, 0)).toBe(0);
    expect(transferSoFar(wasm, wasm.bytes / 2)).toBe(Math.round(wasm.transferBytes / 2));
    expect(transferSoFar(wasm, wasm.bytes * 2)).toBe(wasm.transferBytes);
    expect(transferSoFar(wasm, Number.NaN)).toBe(0);
  });
});

describe("hex", () => {
  it("writes a digest as lowercase hex", () => {
    expect(hex(new Uint8Array([0, 15, 255]).buffer)).toBe("000fff");
  });
});
