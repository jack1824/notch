import { describe, expect, it } from "vitest";
import {
  chunkUrls,
  CHUNK_MAX_BYTES,
  downloadBytes,
  downloadMegabytes,
  expectedHash,
  hex,
  isAssetUrl,
  maxBytes,
  MODEL_BYTES,
  PUBLIC_PATH,
  RESOURCES_BYTES,
  RESOURCES_SHA256,
  RESOURCES_URL,
  RUNTIME_BYTES,
  type ResourceEntry,
} from "./assets";

const CHUNK = "aa485cf3e0ed8b52a2e2e1c4b2fd4b5bc1f84a0fd5d3a6b7b0c2c1d6f4e9a811";

describe("the pinned files", () => {
  it("knows only the pinned path", () => {
    expect(isAssetUrl(RESOURCES_URL)).toBe(true);
    expect(isAssetUrl(new URL(`${PUBLIC_PATH}${CHUNK}`))).toBe(true);
    expect(isAssetUrl("https://staticimgly.com/@imgly/background-removal-data/1.6.0/dist/resources.json")).toBe(false);
    expect(isAssetUrl("/api/files/a/b.jpg")).toBe(false);
  });

  it("expects the pinned manifest hash and a chunk's own name", () => {
    expect(expectedHash(RESOURCES_URL)).toBe(RESOURCES_SHA256);
    expect(expectedHash(`${RESOURCES_URL}?v=1`)).toBe(RESOURCES_SHA256);
    expect(expectedHash(`${PUBLIC_PATH}${CHUNK}`)).toBe(CHUNK);
  });

  it("refuses anything else under the path", () => {
    expect(expectedHash(`${PUBLIC_PATH}models/isnet_fp16`)).toBeNull();
    expect(expectedHash(`${PUBLIC_PATH}${CHUNK.toUpperCase()}`)).toBeNull();
    expect(expectedHash(`${PUBLIC_PATH}${CHUNK}x`)).toBeNull();
    expect(expectedHash("https://example.com/resources.json")).toBeNull();
  });

  it("caps each file", () => {
    expect(maxBytes(RESOURCES_URL)).toBe(RESOURCES_BYTES);
    expect(maxBytes(`${PUBLIC_PATH}${CHUNK}`)).toBe(CHUNK_MAX_BYTES);
  });

  it("says the first download in MB: 56 for phones, 100 for desktops", () => {
    expect(downloadBytes("isnet_quint8")).toBe(RESOURCES_BYTES + RUNTIME_BYTES + MODEL_BYTES.isnet_quint8);
    expect(downloadMegabytes("isnet_quint8")).toBe(56);
    expect(downloadMegabytes("isnet_fp16")).toBe(100);
  });

  it("lists the chunks a model needs: the model and the CPU runtime", () => {
    const entry = (name: string): ResourceEntry => ({ size: 1, mime: "x", chunks: [{ name, hash: name, offsets: [0, 1] }] });
    const manifest = {
      "/models/isnet_fp16": entry("a".repeat(64)),
      "/models/isnet_quint8": entry("b".repeat(64)),
      "/onnxruntime-web/ort-wasm-simd-threaded.wasm": entry("c".repeat(64)),
      "/onnxruntime-web/ort-wasm-simd-threaded.mjs": entry("d".repeat(64)),
      "/onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm": entry("e".repeat(64)),
    };
    expect(chunkUrls(manifest, "isnet_quint8")).toEqual(["b", "c", "d"].map((c) => `${PUBLIC_PATH}${c.repeat(64)}`));
    expect(() => chunkUrls({}, "isnet_fp16")).toThrow(/manifest/);
  });

  it("writes a digest as hex", () => {
    expect(hex(new Uint8Array([0, 15, 255]).buffer)).toBe("000fff");
  });
});
