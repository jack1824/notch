import { describe, expect, it } from "vitest";
import { classifyCutoutFailure, CUTOUT_FAILURE_KINDS, CutoutError, cutoutFailureCopy, cutoutFailureKindOf } from "./failure";

describe("classifyCutoutFailure", () => {
  it("calls a failed download, or any load while offline, a network failure", () => {
    expect(classifyCutoutFailure("load", "TypeError: Failed to fetch")).toBe("network");
    expect(classifyCutoutFailure("load", "Resource metadata not found.", false)).toBe("network");
    expect(classifyCutoutFailure("load", "A background tool file does not match the pinned build")).toBe("network");
  });

  it("finds memory at either step", () => {
    expect(classifyCutoutFailure("load", "RangeError: WebAssembly.Memory(): could not allocate memory")).toBe("memory");
    expect(classifyCutoutFailure("run", "RangeError: Array buffer allocation failed")).toBe("memory");
  });

  it("calls a photo that does not decode a decode failure, only while running", () => {
    expect(classifyCutoutFailure("run", "InvalidStateError: The source image could not be decoded.")).toBe("decode");
    expect(classifyCutoutFailure("load", "could not be decoded")).toBe("failed");
  });

  it("calls the rest a plain failure", () => {
    expect(classifyCutoutFailure("run", "Failed to create session")).toBe("failed");
    expect(classifyCutoutFailure("run", "Failed to fetch")).toBe("failed");
  });
});

describe("cutoutFailureCopy", () => {
  it("has a plain sentence for every kind, without em dashes", () => {
    for (const kind of CUTOUT_FAILURE_KINDS) {
      const { message } = cutoutFailureCopy(kind);
      expect(message.length).toBeGreaterThan(10);
      expect(message).not.toMatch(/—/);
    }
  });

  it("offers Try again only where it can help", () => {
    expect(cutoutFailureCopy("network").canRetry).toBe(true);
    expect(cutoutFailureCopy("memory").canRetry).toBe(true);
    expect(cutoutFailureCopy("failed").canRetry).toBe(true);
    expect(cutoutFailureCopy("unsupported").canRetry).toBe(false);
    expect(cutoutFailureCopy("decode").canRetry).toBe(false);
  });

  it("reads the kind of a tagged error, else failed", () => {
    expect(cutoutFailureKindOf(new CutoutError("network", "x"))).toBe("network");
    expect(cutoutFailureKindOf(new Error("x"))).toBe("failed");
  });
});
