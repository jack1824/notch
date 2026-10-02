import { describe, expect, it } from "vitest";
import { chooseVariant, DEPTH_MODEL_ID, DEPTH_VARIANTS, downloadShare, fitWithin, modelFileUrl } from "./model";

describe("chooseVariant", () => {
  it("runs on the GPU only with half floats", () => {
    expect(chooseVariant({ adapter: true, f16: true }).device).toBe("webgpu");
    expect(chooseVariant({ adapter: true, f16: false }).device).toBe("wasm");
    expect(chooseVariant({ adapter: false, f16: false }).device).toBe("wasm");
  });

  it("knows each variant's download", () => {
    expect(DEPTH_VARIANTS.wasm.dtype).toBe("q8");
    expect(DEPTH_VARIANTS.wasm.bytes).toBeGreaterThan(38_000_000);
    expect(DEPTH_VARIANTS.wasm.bytes).toBeLessThan(39_000_000);
    expect(DEPTH_VARIANTS.webgpu.dtype).toBe("fp16");
    expect(DEPTH_VARIANTS.webgpu.bytes).toBeGreaterThan(50_000_000);
  });
});

describe("modelFileUrl", () => {
  it("is the pinned file on the hub", () => {
    expect(modelFileUrl("onnx/model_quantized.onnx_data")).toMatch(
      new RegExp(`^https://huggingface\\.co/${DEPTH_MODEL_ID}/resolve/[0-9a-f]{40}/onnx/model_quantized\\.onnx_data$`),
    );
  });
});

describe("downloadShare", () => {
  it("is the share of the variant downloaded, never past 1", () => {
    const { bytes } = DEPTH_VARIANTS.wasm;
    expect(downloadShare(0, bytes)).toBe(0);
    expect(downloadShare(bytes / 2, bytes)).toBeCloseTo(0.5);
    expect(downloadShare(bytes * 2, bytes)).toBe(1);
    expect(downloadShare(Number.NaN, bytes)).toBe(0);
    expect(downloadShare(10, 0)).toBe(0);
  });
});

describe("fitWithin", () => {
  it("scales down to the longest side", () => {
    expect(fitWithin(4032, 3024, 768)).toEqual({ width: 768, height: 576 });
    expect(fitWithin(3024, 4032, 768)).toEqual({ width: 576, height: 768 });
  });

  it("never scales up", () => {
    expect(fitWithin(500, 300, 768)).toEqual({ width: 500, height: 300 });
  });
});
