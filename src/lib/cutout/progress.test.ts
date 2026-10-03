import { describe, expect, it } from "vitest";
import { DEFAULT_INFERENCE_MS, jobShare, stepOf } from "./progress";

describe("jobShare", () => {
  it("moves through the steps in order", () => {
    const shares = [
      jobShare("decode"),
      jobShare("inference", 0),
      jobShare("inference", DEFAULT_INFERENCE_MS),
      jobShare("mask"),
      jobShare("encode"),
      jobShare("saving"),
      jobShare("done"),
    ];
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares[shares.length - 1]).toBe(1);
  });

  it("eases the model's run towards 0.80 and never past it", () => {
    expect(jobShare("inference", 0, 4000)).toBeCloseTo(0.1);
    expect(jobShare("inference", 2000, 4000)).toBeGreaterThan(0.45);
    expect(jobShare("inference", 4000, 4000)).toBeCloseTo(0.8);
    expect(jobShare("inference", 60000, 4000)).toBeCloseTo(0.8);
    expect(jobShare("inference", 1000, 0)).toBeLessThan(0.8);
  });
});

describe("stepOf", () => {
  it("reads the library's compute keys only", () => {
    expect(stepOf("compute:inference")).toBe("inference");
    expect(stepOf("compute:encode")).toBe("encode");
    expect(stepOf("fetch:/models/isnet_fp16")).toBeNull();
  });
});
