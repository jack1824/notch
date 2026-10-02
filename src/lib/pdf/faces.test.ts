import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectPdfView, techPackPdfView } from "../data/pdf";
import { studentOf } from "../data/studio";
import { ID, SHOWCASE_ID } from "../mock";
import { buildSeed } from "../store/seed";
import { FALLBACK_FONTS, facesFor, fallbackFamilies, pdfFaces, printable, printableContent } from "./faces";
import { FONT_FILES, wordBreaks } from "./fonts";
import { PDF_FONTS } from "./theme";

describe("fallbackFamilies", () => {
  it("needs none for text every design face draws", () => {
    expect(fallbackFamilies("Monsoon, reworked in khadi. Café crème, “quoted” – 25% … €40™")).toEqual([]);
    expect(fallbackFamilies("")).toEqual([]);
  });

  it("brings in Noto Sans for signs a design face lacks", () => {
    expect(fallbackFamilies("Khadi at ₹180 a metre")).toEqual([FALLBACK_FONTS.latin]);
    expect(fallbackFamilies("½ in seam allowance, ± 0.5")).toEqual([FALLBACK_FONTS.latin]);
    expect(fallbackFamilies("Bāndhaṇī")).toEqual([FALLBACK_FONTS.latin]);
    expect(fallbackFamilies("front → back")).toEqual([FALLBACK_FONTS.latin]);
  });

  it("brings in the face of each Indian script used, before Noto Sans", () => {
    expect(fallbackFamilies("खादी")).toEqual([FALLBACK_FONTS.devanagari]);
    expect(fallbackFamilies("கதர் and খাদি")).toEqual([FALLBACK_FONTS.bengali, FALLBACK_FONTS.tamil]);
    expect(fallbackFamilies("ਖੱਦਰ ખાદી ଖଦି ఖాదీ ಖಾದಿ ഖാദി")).toEqual([
      FALLBACK_FONTS.gurmukhi,
      FALLBACK_FONTS.gujarati,
      FALLBACK_FONTS.oriya,
      FALLBACK_FONTS.telugu,
      FALLBACK_FONTS.kannada,
      FALLBACK_FONTS.malayalam,
    ]);
    expect(fallbackFamilies("खादी ₹180")).toEqual([FALLBACK_FONTS.devanagari, FALLBACK_FONTS.latin]);
  });

  it("loads no fallback for the seed's projects and tech pack", () => {
    const t = buildSeed();
    const aditi = studentOf(t, "aditirao");
    const kabir = studentOf(t, "kabirmenon");
    expect(facesFor(projectPdfView(t, aditi, ID.project.monsoon)).sans).toEqual([PDF_FONTS.sans]);
    expect(facesFor(projectPdfView(t, kabir, SHOWCASE_ID.project.kabirIndigo)).serif).toEqual([PDF_FONTS.serif]);
    expect(facesFor(techPackPdfView(t, aditi, ID.project.monsoon)).mono).toEqual([PDF_FONTS.mono]);
  });
});

describe("pdfFaces", () => {
  it("puts the fallbacks behind each design face, and IBM Plex Mono last for arrows", () => {
    const faces = pdfFaces([FALLBACK_FONTS.devanagari, FALLBACK_FONTS.latin]);
    expect(faces.serif).toEqual([PDF_FONTS.serif, FALLBACK_FONTS.devanagari, FALLBACK_FONTS.latin, PDF_FONTS.mono]);
    expect(faces.mono).toEqual([PDF_FONTS.mono, FALLBACK_FONTS.devanagari, FALLBACK_FONTS.latin]);
    expect(pdfFaces([FALLBACK_FONTS.tamil]).sans).toEqual([PDF_FONTS.sans, FALLBACK_FONTS.tamil]);
  });

  it("names only registered families, each with its file in public/fonts/pdf", () => {
    const families = new Set(FONT_FILES.map((font) => font.family));
    for (const family of Object.values(FALLBACK_FONTS)) expect(families.has(family)).toBe(true);
    for (const font of FONT_FILES) {
      expect(readFileSync(path.resolve("public/fonts/pdf", font.file)).subarray(0, 4).toString("hex")).toBe("00010000");
    }
  });
});

describe("wordBreaks", () => {
  it("keeps a word whole, and marks a long one's breaks with empty parts react-pdf breaks at without a hyphen", () => {
    expect(wordBreaks("khadi")).toEqual(["khadi"]);
    expect(wordBreaks("https://example.com/abc")).toEqual(["https://", "", "example", "", ".com/", "", "abc"]);
    expect(wordBreaks("https://example.com/abc").join("")).toBe("https://example.com/abc");
  });
});

describe("printable", () => {
  it("leaves out emoji, closing up the space around them", () => {
    expect(printable("Rain 🌧️ on laterite")).toBe("Rain on laterite");
    expect(printable("🧵 Thread")).toBe("Thread");
    expect(printable("Done ✅")).toBe("Done");
    expect(printable("Team 👩🏽‍🎨👨‍👩‍👧 and 🇮🇳 flags")).toBe("Team and flags");
  });

  it("keeps the signs the faces draw, and every script", () => {
    expect(printable("Notch™ © 2026, front ↔ back")).toBe("Notch™ © 2026, front ↔ back");
    expect(printable("खादी, കതർ‍ and ₹180")).toBe("खादी, കതർ‍ and ₹180");
  });

  it("cleans every string of a view, keeping its shape", () => {
    expect(printableContent({ title: "Monsoon 🌧️", items: [{ name: "🧵" }], count: 2 })).toEqual({
      title: "Monsoon",
      items: [{ name: "" }],
      count: 2,
    });
  });
});
