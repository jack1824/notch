import { describe, expect, it } from "vitest";
import { itemLabel, savedFromCaption, savedFromLine, sourceCaption, uploadLabel } from "./captions";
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

describe("uploadLabel and itemLabel", () => {
  it("keeps a file name that names the picture, never a camera's", () => {
    expect(uploadLabel("khadi-swatch_02.jpg")).toBe("khadi swatch 02");
    expect(uploadLabel("IMG_2041.HEIC")).toBeNull();
    expect(uploadLabel("PXL_20260912_101500.jpg")).toBeNull();
    expect(uploadLabel("image (3).png")).toBeNull();
    expect(uploadLabel("1234.png")).toBeNull();
    expect(uploadLabel(null)).toBeNull();
  });

  it("names a picture by its title, else Picture and its day, never Upload", () => {
    const base = { source: "upload" as const, source_label: null, created_at: "2026-10-02T20:00:00Z" };
    expect(itemLabel({ ...base, title: "Laterite wall" })).toBe("Laterite wall");
    expect(itemLabel({ ...base, title: null })).toBe("Picture, Oct 3");
    expect(itemLabel({ ...base, title: null, source: "camera" })).toBe("Picture, Oct 3");
    expect(itemLabel({ ...base, title: null, source_label: "khadi swatch" })).toBe("khadi swatch");
    expect(itemLabel({ ...base, title: null, source: "pinterest", source_label: "Ajrakh board" })).toBe("Pinterest, Ajrakh board");
  });
});
