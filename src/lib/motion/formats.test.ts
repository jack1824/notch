import { describe, expect, it } from "vitest";
import {
  aspectOf,
  baseVideoType,
  megabytes,
  OUTPUT_SIZE,
  pickRecordingType,
  ratioLabel,
  VIDEO_BITS_PER_SECOND,
  videoFileName,
  videoTypeLabel,
} from "./formats";

describe("output sizes", () => {
  it("records 9:16 at 720 x 1280 and the square at 720 x 720", () => {
    expect(OUTPUT_SIZE.reel).toEqual({ width: 720, height: 1280 });
    expect(OUTPUT_SIZE.story).toEqual({ width: 720, height: 1280 });
    expect(OUTPUT_SIZE.square).toEqual({ width: 720, height: 720 });
    expect(aspectOf("reel")).toBeCloseTo(9 / 16);
    expect(aspectOf("square")).toBe(1);
    expect(ratioLabel("story")).toBe("9:16");
    expect(ratioLabel("square")).toBe("1:1");
  });

  it("keeps the longest ad under the store's 15 MB limit", () => {
    const bytes = (VIDEO_BITS_PER_SECOND / 8) * 15;
    expect(bytes).toBeLessThan(15 * 1024 * 1024 * 0.75);
  });
});

describe("pickRecordingType", () => {
  it("prefers MP4 with H.264", () => {
    expect(pickRecordingType(() => true)).toBe("video/mp4;codecs=avc1.4d401f");
  });

  it("falls back to WebM", () => {
    expect(pickRecordingType((type) => type.startsWith("video/webm"))).toBe("video/webm;codecs=vp9");
    expect(pickRecordingType((type) => type === "video/webm")).toBe("video/webm");
  });

  it("is null when the browser records none", () => {
    expect(pickRecordingType(() => false)).toBeNull();
  });
});

describe("baseVideoType", () => {
  it("drops the codecs", () => {
    expect(baseVideoType("video/mp4;codecs=avc1.42e01f")).toBe("video/mp4");
    expect(baseVideoType("video/webm; codecs=vp9")).toBe("video/webm");
    expect(baseVideoType("VIDEO/WEBM")).toBe("video/webm");
  });

  it("refuses anything else", () => {
    expect(baseVideoType("video/quicktime")).toBeNull();
    expect(baseVideoType("image/png")).toBeNull();
    expect(baseVideoType("")).toBeNull();
  });

  it("labels the two", () => {
    expect(videoTypeLabel("video/mp4")).toBe("MP4");
    expect(videoTypeLabel("video/webm")).toBe("WebM");
  });
});

describe("videoFileName", () => {
  it("names the file after the ad", () => {
    expect(videoFileName("Monsoon", "reel", 10, "video/mp4")).toBe("monsoon-reel-10s.mp4");
    expect(videoFileName("Kolam, knitted", "square", 6, "video/webm")).toBe("kolam-knitted-square-6s.webm");
    expect(videoFileName("Résumé été", "story", 15, "video/mp4")).toBe("resume-ete-story-15s.mp4");
  });

  it("has a name when the ad has no text", () => {
    expect(videoFileName("  ", "reel", 10, "video/mp4")).toBe("motion-ad-reel-10s.mp4");
    expect(videoFileName("!!!", "reel", 10, "video/mp4")).toBe("motion-ad-reel-10s.mp4");
  });
});

describe("megabytes", () => {
  it("reads to one decimal", () => {
    expect(megabytes(6_250_000)).toBe("6.3\u00A0MB");
    expect(megabytes(38_578_335)).toBe("38.6\u00A0MB");
    expect(megabytes(-1)).toBe("0.0\u00A0MB");
  });
});
