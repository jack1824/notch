import { describe, expect, it } from "vitest";
import { IMAGE_TOO_LARGE, IMAGE_TYPE_REFUSED } from "@/lib/saving";
import { checkChosenFiles, pictureName, refusedToast } from "./picture-files";

const MB = 1024 * 1024;
const file = (name: string, type: string, size = 200_000) => ({ name, type, size });

describe("pictureName", () => {
  it("names a picture by its description, then its title, then its source caption", () => {
    expect(pictureName({ alt: "Indigo stripes on khadi", label: "Upload" })).toBe("Indigo stripes on khadi");
    expect(pictureName({ alt: "Laterite wall after rain", label: "Laterite wall after rain" })).toBe(
      "Laterite wall after rain",
    );
    expect(pictureName({ alt: null, label: "Upload" })).toBe("Upload");
  });
});

describe("checkChosenFiles", () => {
  it("keeps the images the store takes, in the order chosen", () => {
    const chosen = [file("Test a.png", "image/png"), file("Test b.jpg", "image/jpeg"), file("Test c.webp", "image/webp")];
    expect(checkChosenFiles(chosen)).toEqual({ accepted: chosen, refused: [] });
  });

  it("groups refused files by reason, naming each one, so a mixed choice gives one toast per reason", () => {
    const ok = file("Test ok.png", "image/png");
    const { accepted, refused } = checkChosenFiles([
      file("Test vector.svg", "image/svg+xml"),
      file("Test big.png", "image/png", 16 * MB),
      ok,
      file("Test photo.heic", "image/heic"),
      // The picker's "All files" lets anything through; it is refused out loud, never dropped.
      file("Test doc.pdf", "application/pdf"),
    ]);
    expect(accepted).toEqual([ok]);
    expect(refused).toEqual([
      { problem: IMAGE_TYPE_REFUSED, names: ["Test vector.svg", "Test photo.heic", "Test doc.pdf"] },
      { problem: IMAGE_TOO_LARGE, names: ["Test big.png"] },
    ]);
    expect(refused.map(refusedToast)).toEqual([
      { title: IMAGE_TYPE_REFUSED, description: "Test vector.svg, Test photo.heic, Test doc.pdf" },
      { title: IMAGE_TOO_LARGE, description: "Test big.png" },
    ]);
  });

  it("takes an image of exactly 15 MB and refuses one byte more", () => {
    const { accepted, refused } = checkChosenFiles([
      file("Test edge.jpg", "image/jpeg", 15 * MB),
      file("Test over.jpg", "image/jpeg", 15 * MB + 1),
    ]);
    expect(accepted.map((entry) => entry.name)).toEqual(["Test edge.jpg"]);
    expect(refused).toEqual([{ problem: IMAGE_TOO_LARGE, names: ["Test over.jpg"] }]);
  });
});
