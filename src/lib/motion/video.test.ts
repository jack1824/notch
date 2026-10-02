import { describe, expect, it } from "vitest";
import { byteRange, sniffVideo, webmDurationMs, withWebmDuration } from "./video";

describe("sniffVideo", () => {
  it("knows WebM and MP4 by their first bytes", () => {
    expect(sniffVideo(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f]))).toBe("video/webm");
    expect(sniffVideo(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]))).toBe("video/mp4");
  });

  it("refuses anything else", () => {
    expect(sniffVideo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBeNull();
    expect(sniffVideo(new Uint8Array([]))).toBeNull();
  });
});

describe("byteRange", () => {
  it("sends the whole file without a range", () => {
    expect(byteRange(null, 100)).toBeNull();
    expect(byteRange("items=0-1", 100)).toBeNull();
    expect(byteRange("bytes=0-1,5-6", 100)).toBeNull();
  });

  it("reads a start and an end", () => {
    expect(byteRange("bytes=0-", 100)).toEqual({ start: 0, end: 99 });
    expect(byteRange("bytes=10-19", 100)).toEqual({ start: 10, end: 19 });
    expect(byteRange("bytes=90-500", 100)).toEqual({ start: 90, end: 99 });
  });

  it("reads the last bytes", () => {
    expect(byteRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange("bytes=-500", 100)).toEqual({ start: 0, end: 99 });
  });

  it("refuses a range past the end", () => {
    expect(byteRange("bytes=100-", 100)).toBe("unsatisfiable");
    expect(byteRange("bytes=-0", 100)).toBe("unsatisfiable");
  });

  it("ignores a backwards range", () => {
    expect(byteRange("bytes=20-10", 100)).toBeNull();
  });
});

/** A WebM shaped as MediaRecorder writes it: EBML header, a Segment of unknown size, Info, a Cluster. */
function liveWebm(segmentSize: number[] = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]): Uint8Array {
  const header = [0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x82, 0x81, 0x77];
  // Info: TimecodeScale 1,000,000 and a MuxingApp "x".
  const info = [0x15, 0x49, 0xa9, 0x66, 0x8b, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, 0x4d, 0x80, 0x81, 0x78];
  const cluster = [0x1f, 0x43, 0xb6, 0x75, 0x82, 0xe7, 0x80];
  return new Uint8Array([...header, 0x18, 0x53, 0x80, 0x67, ...segmentSize, ...info, ...cluster]);
}

describe("withWebmDuration", () => {
  it("writes the length into a live recording", () => {
    const original = liveWebm();
    expect(webmDurationMs(original)).toBeNull();
    const fixed = withWebmDuration(original, 10_000);
    expect(fixed.length).toBe(original.length + 11);
    expect(webmDurationMs(fixed)).toBe(10_000);
    expect(sniffVideo(fixed)).toBe("video/webm");
    // The cluster after Info is untouched.
    expect(Array.from(fixed.slice(-7))).toEqual(Array.from(original.slice(-7)));
  });

  it("grows a Segment of known size by as much", () => {
    const rest = 16 + 7;
    const original = liveWebm([0x80 | rest]);
    const fixed = withWebmDuration(original, 6_000);
    expect(webmDurationMs(fixed)).toBe(6_000);
    // The Segment's one-byte size now counts the Duration too.
    expect(fixed[13]).toBe(0x80 | (rest + 11));
  });

  it("leaves a file with a Duration, or one it cannot read, as it was", () => {
    const fixed = withWebmDuration(liveWebm(), 10_000);
    expect(withWebmDuration(fixed, 4_000)).toBe(fixed);
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]);
    expect(withWebmDuration(mp4, 4_000)).toBe(mp4);
    expect(withWebmDuration(liveWebm(), 0)).toEqual(liveWebm());
  });
});
