import { describe, expect, it } from "vitest";
import { classifyDepthFailure, DEPTH_FAILURE_KINDS, DepthError, depthFailureCopy, failureKindOf } from "./failure";

describe("classifyDepthFailure", () => {
  it("calls a failed download a network failure", () => {
    expect(classifyDepthFailure("load", "TypeError: Failed to fetch")).toBe("network");
    expect(classifyDepthFailure("load", 'Could not locate file: "https://huggingface.co/x/onnx/model.onnx".')).toBe("network");
    expect(classifyDepthFailure("load", "NetworkError when attempting to fetch resource.")).toBe("network");
  });

  it("calls any load failure while offline a network failure", () => {
    expect(classifyDepthFailure("load", "Something odd", false)).toBe("network");
  });

  it("finds memory at either step", () => {
    expect(classifyDepthFailure("load", "RangeError: WebAssembly.Memory(): could not allocate memory")).toBe("memory");
    expect(classifyDepthFailure("run", "RangeError: Array buffer allocation failed")).toBe("memory");
    expect(classifyDepthFailure("run", "Error: Out of memory")).toBe("memory");
  });

  it("calls the rest a plain failure, a run never a network one", () => {
    expect(classifyDepthFailure("load", "no available backend found. ERR: [wasm] RuntimeError: unreachable")).toBe("failed");
    expect(classifyDepthFailure("run", "Failed to fetch")).toBe("failed");
  });
});

describe("depthFailureCopy", () => {
  it("has a plain sentence for every kind, without em dashes", () => {
    for (const kind of DEPTH_FAILURE_KINDS) {
      const { message } = depthFailureCopy(kind);
      expect(message.length).toBeGreaterThan(20);
      expect(message).not.toMatch(/[—–]/);
      expect(message.endsWith(".")).toBe(true);
    }
  });

  it("offers to try again unless the browser cannot do it", () => {
    expect(depthFailureCopy("network").canRetry).toBe(true);
    expect(depthFailureCopy("memory").canRetry).toBe(true);
    expect(depthFailureCopy("failed").canRetry).toBe(true);
    expect(depthFailureCopy("unsupported").canRetry).toBe(false);
  });

  it("only blames the connection for a network failure", () => {
    for (const kind of DEPTH_FAILURE_KINDS) {
      expect(depthFailureCopy(kind).message.includes("connection")).toBe(kind === "network");
    }
  });
});

describe("failureKindOf", () => {
  it("reads a tagged error and calls anything else a failure", () => {
    expect(failureKindOf(new DepthError("memory", "worker stopped"))).toBe("memory");
    expect(failureKindOf(new Error("x"))).toBe("failed");
    expect(failureKindOf("x")).toBe("failed");
  });
});
