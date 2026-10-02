import path from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { beforeAll, describe, expect, it } from "vitest";
import { projectPdfView, techPackPdfView } from "../data/pdf";
import { studentOf } from "../data/studio";
import { ID, monsoonLook3, SHOWCASE_ID } from "../mock";
import { createProject, editContext } from "../store/edits";
import { buildSeed } from "../store/seed";
import { TEMPLATES } from "../templates";
import type { TechPack } from "../types";
import { registerPdfFonts } from "./fonts";
import { planPages, type Measure } from "./layout";
import { ProjectDocument } from "./ProjectDocument";
import { fontMeasure } from "./render";
import { contentHeight, headerHeight, lookNameType, planTechPackPages } from "./tech-pack-layout";
import { TechPackDocument } from "./TechPackDocument";

// The documents rendered for real (react-pdf on Node, the fonts from public/fonts/pdf): each
// page the plan makes is one page of the PDF, so no text or picture spills onto a page the
// plan did not make. The layout itself is checked by eye (the M7 report); these catch a
// change that breaks rendering or overflows a page.

const t = buildSeed();
const aditi = studentOf(t, "aditirao");
const kabir = studentOf(t, "kabirmenon");

/** A document element as renderToBuffer types it (createElement types it by its own props). */
const asDocument = (element: ReactElement) => element as Parameters<typeof renderToBuffer>[0];

function pageCount(buffer: Buffer): number {
  return buffer.toString("latin1").match(/\/Type \/Page\b/g)?.length ?? 0;
}

/** The fonts a PDF embeds, by name without the subset prefix: "NotoSansDevanagari-Regular". */
function embeddedFonts(buffer: Buffer): string[] {
  const names = buffer.toString("latin1").match(/\/BaseFont \/[A-Z]{6}\+([A-Za-z-]+)/g) ?? [];
  return [...new Set(names.map((name) => name.replace(/^.*\+/, "")))].sort();
}

beforeAll(() => {
  registerPdfFonts(path.resolve("public/fonts/pdf"));
});

describe("ProjectDocument", () => {
  const monsoon = projectPdfView(t, aditi, ID.project.monsoon)!;

  it.each(TEMPLATES.map((template) => [template.id, template] as const))(
    "renders Monsoon in %s on the pages it planned",
    async (_, template) => {
      const buffer = await renderToBuffer(asDocument(createElement(ProjectDocument, { view: monsoon, template, images: new Map() })));
      expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
      expect(pageCount(buffer)).toBe(planPages(monsoon.chapters, template).length);
    },
  );

  it("renders Kabir's project and a project with nothing in it yet", async () => {
    const indigo = projectPdfView(t, kabir, SHOWCASE_ID.project.kabirIndigo)!;
    const tables = buildSeed();
    const project = createProject(tables, aditi, { title: "Test PDF without pictures", color: "#2F3B2C" }, editContext());
    const empty = projectPdfView(tables, aditi, project.id)!;
    for (const view of [indigo, empty]) {
      const template = TEMPLATES[0];
      const buffer = await renderToBuffer(asDocument(createElement(ProjectDocument, { view, template, images: new Map() })));
      expect(pageCount(buffer)).toBe(planPages(view.chapters, template).length);
    }
  });

  it("never lets a chapter's text run past its page, however long it is", async () => {
    // A mood board with its palette and six pictures, its text from a sentence to a page: the
    // plan puts the text beside the pictures only while it fits, so nothing spills over.
    const sentence = "The palette came from laterite walls in Kerala after rain, kept to four natural dyes. ";
    const mood = monsoon.chapters.find((chapter) => chapter.palette)!;
    for (const template of TEMPLATES.filter((candidate) => ["editorial", "zine", "runway", "archive"].includes(candidate.id))) {
      for (let sentences = 1; sentences <= 13; sentences += 3) {
        const chapter = { ...mood, title: "Wet earth, rust and the first grey sky", body: sentence.repeat(sentences).trim() };
        const view = { ...monsoon, chapters: [chapter] };
        const buffer = await renderToBuffer(asDocument(createElement(ProjectDocument, { view, template, images: new Map() })));
        expect(pageCount(buffer), `${template.id}, ${sentences} sentences`).toBe(planPages(view.chapters, template).length);
      }
    }
  });
});

describe("text a design face cannot draw", () => {
  const monsoon = projectPdfView(t, aditi, ID.project.monsoon)!;

  it("draws ₹, ½ and Indian scripts with the Noto fallbacks, and plain English with none", async () => {
    const brief = { ...monsoon.chapters[0], body: "Khadi at ₹180 a metre, ½ in seams. Bāndhaṇī. खादी in Hindi, கதர் in Tamil." };
    const view = { ...monsoon, chapters: [brief] };
    const buffer = await renderToBuffer(
      asDocument(createElement(ProjectDocument, { view, template: TEMPLATES[0], images: new Map() })),
    );
    expect(embeddedFonts(buffer)).toEqual(
      expect.arrayContaining(["NotoSans-Regular", "NotoSansDevanagari-Regular", "NotoSansTamil-Regular"]),
    );
    const plain = await renderToBuffer(
      asDocument(createElement(ProjectDocument, { view: monsoon, template: TEMPLATES[0], images: new Map() })),
    );
    expect(embeddedFonts(plain).some((font) => font.startsWith("Noto"))).toBe(false);
  });

  it("draws a rupee price in the bill of materials", async () => {
    const view = techPackPdfView(t, aditi, ID.project.monsoon)!;
    const pack = { ...monsoonLook3, bom: [{ item: "Shell fabric", details: "Khadi, ₹180 per metre", qty: "2.8 m" }] };
    const buffer = await renderToBuffer(asDocument(createElement(TechPackDocument, { project: view.project, owner: view.owner, pack })));
    expect(embeddedFonts(buffer)).toContain("NotoSans-Regular");
  });
});

describe("long unbroken text", () => {
  const url = "https://www.indiamart.com/proddetail/coconut-shell-buttons-23456789012.html";

  it("keeps a URL in a chapter's column on the pages planned", async () => {
    const monsoon = projectPdfView(t, aditi, ID.project.monsoon)!;
    const mood = monsoon.chapters.find((chapter) => chapter.palette)!;
    const view = { ...monsoon, chapters: [{ ...mood, body: `Buttons from ${url} and ${url}.` }] };
    for (const template of TEMPLATES) {
      const buffer = await renderToBuffer(asDocument(createElement(ProjectDocument, { view, template, images: new Map() })));
      expect(pageCount(buffer), template.id).toBe(planPages(view.chapters, template).length);
    }
  });

  it("keeps a URL in the bill of materials on the pages planned", async () => {
    const view = techPackPdfView(t, aditi, ID.project.monsoon)!;
    const pack: TechPack = {
      ...monsoonLook3,
      bom: Array.from({ length: 24 }, () => ({ item: "Buttons", details: `Supplier page ${url}`, qty: "SKU-CSB-23456789012" })),
    };
    const planned = planTechPackPages(pack.measurements, pack.bom, pack.sizes, pack.sample_size).length;
    expect(planned).toBeGreaterThan(1);
    const buffer = await renderToBuffer(asDocument(createElement(TechPackDocument, { project: view.project, owner: view.owner, pack })));
    expect(pageCount(buffer)).toBe(planned);
  });
});

describe("TechPackDocument", () => {
  const view = techPackPdfView(t, aditi, ID.project.monsoon)!;

  async function render(pack: TechPack) {
    return renderToBuffer(asDocument(createElement(TechPackDocument, { project: view.project, owner: view.owner, pack })));
  }

  it("renders Monsoon's look on one page", async () => {
    expect(pageCount(await render(monsoonLook3))).toBe(1);
  });

  it("renders a long pack on the pages it planned", async () => {
    const pack: TechPack = {
      ...monsoonLook3,
      sizes: ["XS", "S", "M", "L", "XL", "XXL"],
      measurements: Array.from({ length: 40 }, (_, index) => ({
        code: String(index + 1),
        name: index % 3 === 0 ? "Across shoulder, seam to seam at the shoulder point" : "Waist",
        values: { XS: 60 + index, M: 70.5 + index, XXL: 1000 },
        tolerance: 1,
      })),
      bom: Array.from({ length: 20 }, () => ({ item: "Shell fabric", details: "Khadi, 60s count, 44 in width. ".repeat(4), qty: "2.8 m" })),
    };
    const planned = planTechPackPages(pack.measurements, pack.bom, pack.sizes, pack.sample_size).length;
    expect(planned).toBeGreaterThan(2);
    expect(pageCount(await render(pack))).toBe(planned);
  });

  it("fits a long look name with the fonts' own widths, under a taller header, on the pages planned", async () => {
    const measure: Measure = await fontMeasure(["serif"]);
    const pack: TechPack = {
      ...monsoonLook3,
      look_name: "Look 3, the rain dress in hand-block printed khadi with a cotton mul lining and pintucks at the yoke",
      measurements: Array.from({ length: 30 }, (_, index) => ({ ...monsoonLook3.measurements[index % 5], code: String(index) })),
    };
    const name = lookNameType(pack.look_name, measure);
    expect(name.lines).toBe(2);
    const planned = planTechPackPages(pack.measurements, pack.bom, pack.sizes, pack.sample_size, contentHeight(headerHeight(name)));
    const buffer = await renderToBuffer(
      asDocument(createElement(TechPackDocument, { project: view.project, owner: view.owner, pack, measure })),
    );
    expect(pageCount(buffer)).toBe(planned.length);
  });
});
