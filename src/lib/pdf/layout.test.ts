import { describe, expect, it } from "vitest";
import type { ChapterView, PictureView } from "../data/public";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import { chaptersOf } from "../data/public";
import { templateById } from "../templates";
import {
  aspectOf,
  breakParts,
  CONTENT,
  COVER,
  COVER_TEXT,
  coverLayout,
  estimateLines,
  estimateMeasure,
  fileSlug,
  fitWithin,
  imageRequests,
  lineupBoxes,
  MAX_IMAGE_EDGE,
  mixHex,
  mosaicBoxes,
  mosaicColumns,
  paragraphsOf,
  PICTURE_AREA,
  pictureBoxes,
  placePictures,
  planPages,
  printEdge,
  projectPdfName,
  projectPdfNote,
  techPackPdfName,
  textPageType,
  tileNeedsEdge,
  wrapLines,
  type ChapterPage,
  type Measure,
} from "./layout";

const t = buildSeed();
const monsoon = t.projects.find((project) => project.id === ID.project.monsoon)!;
const editorial = templateById("editorial");
const runway = templateById("runway");

function picture(id: string, overrides: Partial<PictureView> = {}): PictureView {
  return { id, src: null, color: "#8E3328", garment: null, alt: null, width: 1000, height: 1250, ...overrides };
}

function chapter(overrides: Partial<ChapterView> = {}): ChapterView {
  return {
    stage: "research",
    number: "02",
    label: "Research",
    anchor: "research",
    title: null,
    body: null,
    pictures: [],
    palette: null,
    techPack: null,
    ...overrides,
  };
}

const chapterPages = (pages: ReturnType<typeof planPages>) =>
  pages.filter((page): page is ChapterPage => page.kind === "chapter");

describe("planPages", () => {
  it("gives Monsoon a cover and one page per chapter", () => {
    const chapters = chaptersOf(t, monsoon);
    const pages = planPages(chapters, editorial);
    expect(pages[0]).toEqual({ kind: "cover" });
    const rest = chapterPages(pages);
    expect(rest.map((page) => chapters[page.chapter].label)).toEqual([
      "Brief",
      "Research and craft study",
      "Mood and color",
      "Motif development",
      "Repeats, colorways and weaves",
      "Sampling",
      "Application",
      "Final collection",
    ]);
    // Text-only chapters are text pages; the mood board's six pictures fit beside its text.
    expect(rest.map((page) => page.arrangement)).toEqual(["none", "beside", "beside", "beside", "none", "beside", "beside", "beside"]);
    expect(rest.find((page) => chapters[page.chapter].stage === "mood")?.pictures).toHaveLength(6);
    // The tech pack excerpt sits on the Application page, beside its one picture.
    const application = rest.find((page) => page.techPack);
    expect(chapters[application!.chapter].stage).toBe("application");
    expect(application?.pictures).toHaveLength(1);
    expect(rest.every((page) => !page.continued)).toBe(true);
  });

  it("continues pictures past a page's room on pages of eight", () => {
    const pictures = Array.from({ length: 15 }, (_, index) => picture(`p${index}`));
    const pages = chapterPages(planPages([chapter({ body: "Short text.", pictures })], editorial));
    expect(pages.map((page) => [page.arrangement, page.pictures.length, page.continued, page.text])).toEqual([
      ["beside", 6, false, true],
      ["full", 8, true, false],
      ["full", 1, true, false],
    ]);
  });

  it("holds four final looks beside the text, and three pictures beside the tech pack flat", () => {
    const looks = Array.from({ length: 5 }, (_, index) => picture(`f${index}`));
    const final = chapterPages(planPages([chapter({ stage: "final", pictures: looks })], editorial));
    expect(final.map((page) => page.pictures.length)).toEqual([4, 1]);

    const techPack = chaptersOf(t, monsoon).find((candidate) => candidate.techPack)!;
    const withFour = { ...techPack, pictures: Array.from({ length: 4 }, (_, index) => picture(`t${index}`)) };
    const pages = chapterPages(planPages([withFour], editorial));
    expect(pages[0]).toMatchObject({ techPack: true, arrangement: "beside", maxColumns: 2 });
    expect(pages.map((page) => page.pictures.length)).toEqual([3, 1]);
  });

  it("gives text too long for the column a page of its own, the pictures after it", () => {
    const body = Array.from({ length: 12 }, () => "A paragraph about the research, long enough to fill a few lines of the column beside the pictures.").join("\n\n");
    const pages = chapterPages(planPages([chapter({ body, pictures: [picture("a"), picture("b")] })], editorial));
    expect(pages.map((page) => [page.arrangement, page.text, page.pictures.length, page.continued])).toEqual([
      ["none", true, 0, false],
      ["full", false, 2, true],
    ]);
  });

  it("lays Runway chapters out as a line-up of up to four looks", () => {
    const chapters = chaptersOf(t, monsoon);
    const pages = chapterPages(planPages(chapters, runway));
    const mood = pages.filter((page) => chapters[page.chapter].stage === "mood");
    expect(mood.map((page) => [page.arrangement, page.pictures.length, page.continued])).toEqual([
      ["lineup", 4, false],
      ["lineup", 2, true],
    ]);
    // The tech pack keeps its flat and table side by side.
    expect(pages.find((page) => page.techPack)?.arrangement).toBe("beside");
  });

  it("is just the cover for a project with nothing written or pinned yet", () => {
    expect(planPages([], editorial)).toEqual([{ kind: "cover" }]);
  });
});

describe("mosaics", () => {
  it("leads with single pictures and never leaves a column short", () => {
    expect(mosaicColumns(1, 3)).toEqual([1]);
    expect(mosaicColumns(2, 3)).toEqual([1, 1]);
    expect(mosaicColumns(3, 3)).toEqual([1, 2]);
    expect(mosaicColumns(4, 3)).toEqual([2, 2]);
    expect(mosaicColumns(5, 3)).toEqual([1, 2, 2]);
    expect(mosaicColumns(6, 3)).toEqual([2, 2, 2]);
    expect(mosaicColumns(7, 4)).toEqual([1, 2, 2, 2]);
    expect(mosaicColumns(0, 3)).toEqual([]);
  });

  it("fills the box, in reading order along the rows", () => {
    const boxes = mosaicBoxes(6, 3, 320, 200, 10);
    expect(boxes.map((box) => [box.x, box.y])).toEqual([
      [0, 0],
      [110, 0],
      [220, 0],
      [0, 105],
      [110, 105],
      [220, 105],
    ]);
    expect(boxes[0]).toMatchObject({ width: 100, height: 95 });
    // Three: one tall picture, then the stacked pair.
    expect(mosaicBoxes(3, 3, 300, 200, 10).map((box) => [box.x, box.y, box.height])).toEqual([
      [0, 0, 200],
      [155, 0, 95],
      [155, 105, 95],
    ]);
  });

  it("keeps one or two photos in their own shape, against the outer edge", () => {
    // A 4:5 photo in a 500 x 475 box: full height, 380 wide, on the right.
    expect(pictureBoxes([0.8], 3, 500, 475, "end", 9)).toEqual([{ x: 120, y: 0, width: 380, height: 475 }]);
    expect(pictureBoxes([0.8], 3, 500, 475, "start", 9)[0].x).toBe(0);
    expect(pictureBoxes([0.8], 3, 500, 475, "center", 9)[0].x).toBe(60);
    // Two portrait photos side by side at one height, filling the width, centered top to bottom.
    const pair = pictureBoxes([0.8, 0.8], 3, 500, 475, "end", 9);
    expect(pair.map((box) => Math.round(box.width))).toEqual([246, 246]);
    expect(Math.round(pair[0].height)).toBe(307);
    expect(Math.round(pair[0].y)).toBe(Math.round((475 - 307.5) / 2));
    // Without a known shape (color tiles), or three and more, they share the box as a mosaic.
    expect(pictureBoxes([null], 3, 500, 475, "end")).toEqual(mosaicBoxes(1, 3, 500, 475));
    expect(pictureBoxes([null, null], 3, 500, 475, "end")).toEqual(mosaicBoxes(2, 3, 500, 475));
    expect(pictureBoxes([1, 1, 1], 3, 500, 475, "end")).toEqual(mosaicBoxes(3, 3, 500, 475));
    expect(aspectOf({ width: 1200, height: 0 })).toBeNull();
  });

  it("stacks two landscape photos, and centers a pair of different shapes in its space", () => {
    // Two 3:2 photos: stacked, they show twice as large as side by side.
    const stacked = pictureBoxes([1.5, 1.5], 3, 500, 475, "end", 9);
    expect(stacked[0].x).toBe(stacked[1].x);
    expect(stacked[1].y).toBeGreaterThan(stacked[0].y);
    expect(Math.round(stacked[0].height + stacked[1].height + 9)).toBe(475);
    // A portrait and a landscape photo: the group sits in the middle, top to bottom, never cropped.
    const mixed = pictureBoxes([0.8, 1.43], 3, PICTURE_AREA.width, PICTURE_AREA.height, "end");
    const top = Math.min(...mixed.map((box) => box.y));
    const bottom = Math.max(...mixed.map((box) => box.y + box.height));
    expect(top).toBeCloseTo(PICTURE_AREA.height - bottom, 5);
    mixed.forEach((box, index) => expect(box.width / box.height).toBeCloseTo([0.8, 1.43][index], 5));
    // A color tile beside a photo takes the photo's shape.
    const withTile = pictureBoxes([0.75, null], 3, 500, 475, "end", 9);
    expect(withTile[1].width / withTile[1].height).toBeCloseTo(0.75, 5);
  });

  it("fills the picture area on Monsoon's research page, whose pictures are color tiles", () => {
    const research = chaptersOf(t, monsoon).find((candidate) => candidate.stage === "research")!;
    const page = planPages([research], editorial)[1] as ChapterPage;
    const placement = placePictures(page, research, editorial)!;
    const bottom = Math.max(...placement.boxes.map((box) => box.y + box.height));
    expect(bottom).toBeCloseTo(PICTURE_AREA.height, 5);
  });

  it("lines looks up full height, at most 3:4", () => {
    expect(lineupBoxes(2, 762, 300, 9).map((box) => [box.x, box.width])).toEqual([
      [0, 225],
      [234, 225],
    ]);
    expect(lineupBoxes(4, 762, 340, 9).every((box) => box.width === (762 - 27) / 4)).toBe(true);
  });
});

describe("text", () => {
  it("splits the student's text into paragraphs, keeping single line breaks", () => {
    expect(paragraphsOf("First line\nsecond line\n\n\nNext paragraph  ")).toEqual(["First line\nsecond line", "Next paragraph"]);
    expect(paragraphsOf("  ")).toEqual([]);
    expect(paragraphsOf(null)).toEqual([]);
  });

  it("estimates lines by words", () => {
    // 10 characters a line at this size and width.
    expect(estimateLines("aaaa bbbb cccc", 10, 50, 0.5)).toBe(2);
    expect(estimateLines("", 10, 50, 0.5)).toBe(0);
    expect(estimateLines("a\nb", 10, 50, 0.5)).toBe(2);
    // A word longer than a line takes the lines it needs.
    expect(estimateLines("abcdefghijklmnopqrstuvwxy", 10, 50, 0.5)).toBe(3);
  });

  it("sets a short text page large and a long one at reading size", () => {
    expect(textPageType("Everyday clothes for the monsoon.").size).toBeGreaterThan(textPageType("x ".repeat(400)).size);
  });

  it("fits the content box between the running head and foot", () => {
    expect(CONTENT.height).toBeGreaterThan(450);
    expect(CONTENT.y + CONTENT.height).toBeLessThan(595.28);
  });
});

describe("pictures for the PDF", () => {
  it("lists each stored image once, with the color under it, at the size its largest box needs", () => {
    const hero = picture("hero", { src: "/api/files/a/1.webp", color: "#111111", width: 4000, height: 5000 });
    const chapters = [
      chapter({ pictures: [picture("x", { src: "/api/files/a/1.webp", color: "#222222", width: 4000, height: 5000 }), picture("y")] }),
      chapter({ pictures: [picture("z", { src: "/api/files/a/2.jpg", color: "#333333", width: 4032, height: 3024 })] }),
    ];
    const requests = imageRequests({ cover: { hero, supporting: [] }, chapters }, editorial);
    expect(requests.map((request) => [request.src, request.fill])).toEqual([
      ["/api/files/a/1.webp", "#111111"],
      ["/api/files/a/2.jpg", "#333333"],
    ]);
    // The cover's picture side, 595pt tall at 300 dpi: past the 2400px cap.
    expect(requests[0].edge).toBe(MAX_IMAGE_EDGE);
    // A lone landscape photo beside the text: what its box needs, well under the cap.
    expect(requests[1].edge).toBeLessThan(MAX_IMAGE_EDGE);
    expect(requests[1].edge).toBeGreaterThan(1500);
  });

  it("asks for 300 dpi of the box a picture fills, never more than the picture has", () => {
    // A 200 x 250pt tile is 833 x 1042px at 300 dpi; a 4:5 photo covers it at 1042px tall.
    expect(printEdge({ width: 4000, height: 5000 }, { width: 200, height: 250 })).toBe(1042);
    // Cropped to a square tile, the photo must cover the tile's width.
    expect(printEdge({ width: 3000, height: 2000 }, { width: 200, height: 200 })).toBe(1250);
    expect(printEdge({ width: 600, height: 800 }, { width: 400, height: 500 })).toBe(800);
    expect(printEdge({ width: 0, height: 0 }, { width: 200, height: 250 })).toBe(MAX_IMAGE_EDGE);
  });

  it("scales a picture down to 2400 on its longest edge, never up", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 2400, height: 1800 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 600)).toEqual({ width: 1, height: 1 });
  });
});

describe("long words", () => {
  it("keeps ordinary words whole", () => {
    expect(breakParts("khadi")).toEqual(["khadi"]);
    expect(breakParts("hand-block")).toEqual(["hand-block"]);
    expect(breakParts("sustainability.")).toEqual(["sustainability."]);
  });

  it("breaks a URL after its slashes and separators and before the dots inside it", () => {
    expect(breakParts("https://www.indiamart.com/proddetail/coconut-shell-buttons.html")).toEqual([
      "https://",
      "www",
      ".indiamart",
      ".com/",
      "proddetail/",
      "coconut-",
      "shell-",
      "buttons",
      ".html",
    ]);
    expect(breakParts("https://www.indiamart.com/proddetail/coconut-shell-buttons.html").join("")).toBe(
      "https://www.indiamart.com/proddetail/coconut-shell-buttons.html",
    );
  });

  it("breaks a long run of letters and digits anywhere", () => {
    const parts = breakParts("SKU-CSB234567890123456789");
    expect(parts[0]).toBe("SKU-");
    expect(parts.slice(1)).toEqual([..."CSB234567890123456789"]);
  });

  it("estimates a long word's lines from where it can break", () => {
    // 10 characters a line: a 40-character URL takes four or five lines, never one.
    const url = "https://example.com/aaaaaa/bbbbbb/cccccc";
    expect(estimateLines(url, 10, 50, 0.5)).toBeGreaterThanOrEqual(4);
    expect(estimateLines(`Supplier page ${url}`, 10, 50, 0.5)).toBeGreaterThanOrEqual(5);
  });
});

describe("the cover", () => {
  const editorialMeasure: Measure = estimateMeasure;

  it("wraps measured words onto lines", () => {
    // Each character 1pt wide: "aaa bbb" is 7pt.
    const measure: Measure = (text) => text.length;
    expect(wrapLines("aaa bbb ccc", "sans", 10, 7, measure)).toBe(2);
    expect(wrapLines("aaa bbb ccc", "sans", 10, 11, measure)).toBe(1);
    expect(wrapLines("", "sans", 10, 11, measure)).toBe(0);
    expect(wrapLines("aaaaaaaaaaaaaaaaaaaa", "sans", 10, 5, measure)).toBe(4);
  });

  it("is the preview page at A4 landscape", () => {
    const scale = 841.89 / 620;
    expect(COVER.hero + COVER.text).toBeCloseTo(841.89, 2);
    // The preview's flex: the picture 278 of 620, the text side 342 with its 32 padding.
    expect(COVER.hero).toBeCloseTo(278 * scale, 5);
    expect(COVER_TEXT.width).toBeCloseTo(278 * scale, 5);
    expect(COVER.tiles.height).toBeCloseTo(110 * scale, 5);
  });

  it("gives the paragraph the whole lines the title and the pictures leave", () => {
    const text = { title: "Monsoon", body: "A paragraph. ".repeat(40), credit: "Aditi Rao, textile design", tiles: true };
    const short = coverLayout(editorial, text, editorialMeasure);
    const long = coverLayout(editorial, { ...text, title: "Monsoon, reworked in khadi" }, editorialMeasure);
    // Both titles at the preview's size; the second takes more lines.
    expect(long.title.size).toBe(short.title.size);
    expect(short.bodyLines).toBeGreaterThan(0);
    expect(long.bodyLines).toBeLessThan(short.bodyLines);
    expect(coverLayout(editorial, { ...text, tiles: false }, editorialMeasure).bodyLines).toBeGreaterThan(short.bodyLines);
    expect(coverLayout(editorial, { ...text, body: "" }, editorialMeasure).bodyLines).toBe(0);
  });

  it("shrinks a long title to at most four lines", () => {
    const title = "A very long project title that keeps going well past what four lines of a large serif can hold at all";
    const layout = coverLayout(editorial, { title, body: "", credit: "Aditi Rao", tiles: true }, editorialMeasure);
    expect(layout.title.size).toBeLessThan(editorial.titleSize * COVER.scale);
    expect(wrapLines(title, "serif", layout.title.size, COVER_TEXT.width, editorialMeasure)).toBeLessThanOrEqual(4);
  });
});

describe("colors and file names", () => {
  it("edges a tile that would melt into the page", () => {
    // Raw khadi on the Archive template's paper; on white it shows, as Madder red does.
    expect(tileNeedsEdge("#E6DCC8", "#E9E4D8")).toBe(true);
    expect(tileNeedsEdge("#1E1F26", "#111114")).toBe(true);
    expect(tileNeedsEdge("#E6DCC8", "#FFFFFF")).toBe(false);
    expect(tileNeedsEdge("#8E3328", "#FFFFFF")).toBe(false);
  });

  it("mixes two colors", () => {
    expect(mixHex("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mixHex("#17181F", "#FFFFFF", 0)).toBe("#17181F");
  });

  it("names the files after the project's slug", () => {
    expect(projectPdfName("monsoon-reworked-in-khadi")).toBe("monsoon-reworked-in-khadi.pdf");
    expect(techPackPdfName("monsoon-reworked-in-khadi")).toBe("monsoon-reworked-in-khadi-tech-pack.pdf");
    expect(fileSlug("Kolam, knitted/../x")).toBe("kolam-knitted-x");
    expect(projectPdfName("")).toBe("project.pdf");
  });

  it("says when pictures were left out, or the project is only a cover", () => {
    expect(projectPdfNote(8, 0)).toBeUndefined();
    expect(projectPdfNote(8, 1)).toBe("One picture could not be added and shows as its color.");
    expect(projectPdfNote(8, 3)).toBe("3 pictures could not be added and show as their color.");
    expect(projectPdfNote(0, 0)).toBe("It has only a cover until the project's stages have text or pictures.");
  });
});
