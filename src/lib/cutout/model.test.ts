import { describe, expect, it } from "vitest";
import { chooseCutoutModel, fitWithin, inputEdge } from "./model";

describe("chooseCutoutModel", () => {
  it("runs the 8-bit model on phones and tablets", () => {
    expect(chooseCutoutModel({ coarsePointer: true })).toBe("isnet_quint8");
    expect(chooseCutoutModel({ coarsePointer: true, deviceMemory: 8 })).toBe("isnet_quint8");
  });

  it("runs the half precision model on a desktop, unless it says it has little memory", () => {
    expect(chooseCutoutModel({ coarsePointer: false })).toBe("isnet_fp16");
    expect(chooseCutoutModel({ coarsePointer: false, deviceMemory: 8 })).toBe("isnet_fp16");
    expect(chooseCutoutModel({ coarsePointer: false, deviceMemory: 4 })).toBe("isnet_quint8");
  });
});

describe("inputEdge and fitWithin", () => {
  it("works at 2048 on desktops and 1600 on phones", () => {
    expect(inputEdge("isnet_fp16")).toBe(2048);
    expect(inputEdge("isnet_quint8")).toBe(1600);
  });

  it("scales the longest side down, never up", () => {
    expect(fitWithin(4000, 3000, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(1200, 1600, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(300, 200, 2048)).toEqual({ width: 300, height: 200 });
  });
});
