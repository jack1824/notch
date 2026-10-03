import { describe, expect, it } from "vitest";
import { cutoutStatusText, type CutoutStatusInput } from "./cutout-status";

const base: CutoutStatusInput = { photos: 4, cutouts: 0, selected: 0, running: null, last: null, unsupported: null };

describe("cutoutStatusText", () => {
  it("says what to do before anything is selected", () => {
    expect(cutoutStatusText({ ...base, photos: 0 })).toBe("Add photos to remove their backgrounds.");
    expect(cutoutStatusText(base)).toBe("Select photos to remove their backgrounds.");
    expect(cutoutStatusText({ ...base, cutouts: 6 })).toBe("Backgrounds removed on 6 photos.");
    expect(cutoutStatusText({ ...base, cutouts: 1 })).toBe("Backgrounds removed on 1 photo.");
  });

  it("counts the selection, then the run as it goes", () => {
    expect(cutoutStatusText({ ...base, selected: 1 })).toBe("1 photo selected.");
    expect(cutoutStatusText({ ...base, selected: 3 })).toBe("3 photos selected.");
    expect(cutoutStatusText({ ...base, selected: 3, running: { kind: "remove", total: 3, finished: 1 } })).toBe(
      "Removing backgrounds, 1 of 3 done.",
    );
    expect(cutoutStatusText({ ...base, running: { kind: "restore", total: 2, finished: 0 } })).toBe("Restoring backgrounds, 0 of 2 done.");
  });

  it("reports a run that ended", () => {
    expect(cutoutStatusText({ ...base, cutouts: 2, last: { kind: "remove", total: 3, changed: 2 } })).toBe(
      "Backgrounds removed on 2 of 3 photos.",
    );
    // All of them: the plain count.
    expect(cutoutStatusText({ ...base, cutouts: 3, last: { kind: "remove", total: 3, changed: 3 } })).toBe(
      "Backgrounds removed on 3 photos.",
    );
    expect(cutoutStatusText({ ...base, last: { kind: "restore", total: 1, changed: 1 } })).toBe("Background restored on 1 photo.");
  });

  it("says when this browser cannot do it", () => {
    const unsupported = "This browser cannot remove backgrounds. Try a recent Chrome, Edge or Safari.";
    expect(cutoutStatusText({ ...base, unsupported })).toBe(unsupported);
    expect(cutoutStatusText({ ...base, photos: 0, unsupported })).toBe("Add photos to remove their backgrounds.");
  });
});
