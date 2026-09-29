import { describe, expect, it } from "vitest";
import { savedFromCaption, savedFromLine, sourceCaption } from "./captions";
import { items } from "./mock";

describe("sourceCaption", () => {
  it("reproduces every caption on the Swatchbook cutting table mockup", () => {
    const captions = items
      .filter((item) => item.kind === "image" && item.canvas_x !== null)
      .map(sourceCaption);
    expect(captions).toEqual([
      "Pinterest, Ajrakh board",
      "Camera, Fort Kochi",
      "Website, monsoon sky",
      "Sketchbook scan",
      "Instagram, share sheet",
      "Material library, kora",
    ]);
  });

  it("reads sensibly without a label", () => {
    expect(sourceCaption({ source: "pinterest", source_label: null })).toBe("Pinterest");
    expect(sourceCaption({ source: "share_sheet", source_label: null })).toBe("Share sheet");
    expect(sourceCaption({ source: "upload", source_label: null })).toBe("Upload");
  });
});

describe("savedFromCaption", () => {
  it("uses the short Today wording", () => {
    expect(savedFromCaption({ source: "camera", source_label: "Fort Kochi" })).toBe("From camera");
    expect(savedFromCaption({ source: "web", source_label: null })).toBe("From a website");
    expect(savedFromCaption({ source: "share_sheet", source_label: "Instagram" })).toBe(
      "From Instagram",
    );
  });
});

describe("savedFromLine", () => {
  it("reads as a sentence under the item title", () => {
    expect(savedFromLine({ source: "camera", source_label: "Fort Kochi" })).toBe(
      "Saved from your camera, Fort Kochi",
    );
    expect(savedFromLine({ source: "pinterest", source_label: null })).toBe("Saved from Pinterest");
    expect(savedFromLine({ source: "share_sheet", source_label: "Instagram" })).toBe("Shared from Instagram");
    expect(savedFromLine({ source: "upload", source_label: "Sketchbook scan" })).toBe(
      "Uploaded, sketchbook scan",
    );
  });
});
