import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import { addItem, createProject, editContext } from "../store/edits";
import { createMaterial } from "../store/edits-toolkit";
import {
  assetLabel,
  generatorView,
  materialLabel,
  MATERIALS_SHOWN,
  palettePulledFrom,
  shareView,
  studentOf,
  swatchbookView,
  todayView,
  workbenchProjectView,
} from "./studio";

// The builders run on the seed, so nothing here reads or writes the store on disk. The
// default student is Aditi Rao, Textile design (src/lib/data/persona.ts).

const t = buildSeed();
const aditi = studentOf(t, "aditirao");

describe("studentOf", () => {
  it("finds the persona, and falls back to the default student", () => {
    expect(studentOf(t, "kabirmenon").discipline).toBe("fashion_design");
    expect(studentOf(t, "nobody").username).toBe("aditirao");
  });
});

describe("todayView", () => {
  it("shows each project's place among its own stages", () => {
    const today = todayView(t, aditi);
    expect(today.user.disciplineLine).toBe("Textile design, final year");
    expect(today.projects.map((project) => `${project.title}: ${project.stageText}`)).toEqual([
      "Monsoon, reworked in khadi: Stage 7 of 8, application",
      "Kolam, knitted: Stage 4 of 8, motif development",
      "Kora cotton, woven: Stage 5 of 8, repeats, colorways and weaves",
    ]);
    // The Front Row card reads the sample visits: an insight from the rules, never empty.
    expect(today.frontRow.insight.text).toBeTruthy();
    expect(today.frontRow.portfolioHref).toBe("/aditirao");
  });
});

describe("workbenchProjectView", () => {
  it("gives the project's own stages with their tools and roles", () => {
    const view = workbenchProjectView(t, aditi, ID.project.monsoon);
    expect(view?.stages).toHaveLength(8);
    expect(view?.stages.filter((stage) => stage.techPackStage).map((stage) => stage.key)).toEqual(["application"]);
    expect(view?.stages.filter((stage) => stage.showsPalette).map((stage) => stage.key)).toEqual(["mood"]);
    expect(view?.stages.find((stage) => stage.key === "develop")?.tools).toEqual([
      "repeat_maker",
      "colorway_studio",
      "weave_studio",
    ]);
    expect(view?.initialStage).toBe("application");
    expect(view?.missingToPublish).toEqual([]);
  });

  it("is null for another student's project", () => {
    expect(workbenchProjectView(t, studentOf(t, "kabirmenon"), ID.project.monsoon)).toBeNull();
  });

  it("opens a new project on its discipline's template, the brief current", () => {
    const tables = buildSeed();
    const project = createProject(tables, aditi, { title: "Kalamkari study", color: "#2F3B2C" }, editContext());
    const view = workbenchProjectView(tables, aditi, project.id);
    expect(view?.stages.map((stage) => stage.label)).toEqual([
      "Brief",
      "Research and craft study",
      "Mood and color",
      "Motif development",
      "Repeats, colorways and weaves",
      "Sampling",
      "Application",
      "Final collection",
    ]);
    expect(view?.stages[0].status).toBe("current");
    expect(view?.initialStage).toBe("brief");
    // A stage with no list of its own shows its template's.
    expect(view?.stages[1].checklist.length).toBeGreaterThan(0);
    expect(view?.missingToPublish).toEqual(["Brief", "Final looks"]);
  });

  it("lists the project's own fabrics and trims on the Materials panel, for any student", () => {
    const tables = buildSeed();
    const project = createProject(tables, aditi, { title: "Kalamkari study", color: "#2F3B2C" }, editContext());
    const empty = workbenchProjectView(tables, aditi, project.id)?.materials;
    expect(empty).toEqual({ rows: [], count: 0, costLabel: null, href: `/studio/workbench/${project.id}/materials` });

    const material = (name: string, over = {}) =>
      createMaterial(
        tables,
        aditi,
        project.id,
        { kind: "fabric", name, swatch_item_id: null, supplier: null, city: null, unit_price: null, unit: "m", qty_per_look: {}, notes: null, ...over },
        editContext(),
      );
    material("Khadi, 60s count", { city: "Tiruppur", unit_price: 380, qty_per_look: { 1: 2.5 } });
    material("Madder dye bath", { supplier: "Bagru dyers", city: "Bagru", swatch_item_id: ID.item.ajrakh });
    for (const name of ["Muslin", "Cotton tape", "Horn buttons"]) material(name);

    const view = workbenchProjectView(tables, aditi, project.id)?.materials;
    expect(view?.count).toBe(5);
    expect(view?.rows).toHaveLength(MATERIALS_SHOWN);
    expect(view?.rows.map((row) => row.label).slice(0, 2)).toEqual(["Khadi, 60s count. Supplier in Tiruppur", "Madder dye bath. Bagru dyers, Bagru"]);
    expect(view?.rows[0].swatch).toBeNull();
    expect(view?.rows[1].swatch?.color).toMatch(/^#/);
    expect(view?.costLabel).toBe("₹950");
    // Another student's materials never show.
    expect(workbenchProjectView(tables, studentOf(tables, "kabirmenon"), project.id)).toBeNull();
  });
});

describe("materialLabel", () => {
  it("writes the name, then who sells it and where", () => {
    expect(materialLabel({ name: "Denim 10oz", supplier: "Arvind", city: "Ahmedabad" })).toBe("Denim 10oz. Arvind, Ahmedabad");
    expect(materialLabel({ name: "Denim 10oz.", supplier: "Arvind", city: null })).toBe("Denim 10oz. Arvind");
    expect(materialLabel({ name: "Chambray", supplier: " ", city: null })).toBe("Chambray");
    expect(materialLabel({ name: " ", supplier: null, city: null })).toBe("Unnamed material");
  });
});

describe("swatchbookView", () => {
  it("gives each card its description, source page and palette state", () => {
    const view = swatchbookView(t, aditi);
    const sketch = view.items.find((item) => item.id === ID.item.sketchbookScan);
    expect(sketch).toMatchObject({
      altText: "Pencil sketch of look 3, an A-line khadi dress",
      source: "upload",
      sourceHref: null,
      needsPalette: false,
    });
    // The seed's pictures have no stored file, so none waits for its colors.
    expect(view.items.some((item) => item.needsPalette)).toBe(false);
    expect(view.items.find((item) => item.kind === "note")?.altText).toBeNull();
  });

  it("marks a stored picture without colors, and keeps a link's address and site", () => {
    const tables = buildSeed();
    const ctx = editContext();
    const shared = addItem(tables, aditi, { kind: "image", source: "share_sheet", storage_path: `${aditi.id}/x.jpg` }, ctx);
    const link = addItem(
      tables,
      aditi,
      { kind: "link", source: "pinterest", url: "https://www.pinterest.com/pin/12345678/", source_label: "Test pinner" },
      ctx,
    );
    const bad = addItem(tables, aditi, { kind: "link", source: "web", url: "javascript:alert(1)" }, ctx);
    const items = swatchbookView(tables, aditi).items;
    expect(items.find((item) => item.id === shared.id)).toMatchObject({ needsPalette: true, imageSrc: `/api/files/${aditi.id}/x.jpg` });
    expect(items.find((item) => item.id === link.id)).toMatchObject({
      sourceHref: "https://www.pinterest.com/pin/12345678/",
      site: "pinterest.com",
      caption: "Pinterest, Test pinner",
      needsPalette: false,
    });
    expect(items.find((item) => item.id === bad.id)).toMatchObject({ sourceHref: null, site: null });
  });
});

describe("shareView", () => {
  it("gives the student's own shared items in order, and the projects to save to", () => {
    const tables = buildSeed();
    const ctx = editContext();
    const first = addItem(tables, aditi, { kind: "image", source: "share_sheet", storage_path: `${aditi.id}/a.jpg` }, ctx);
    const second = addItem(tables, aditi, { kind: "note", source: "share_sheet", note: "Test note" }, ctx);
    const view = shareView(tables, aditi, [second.id, first.id, first.id, ID.item.workwearBoard, "nope"]);
    expect(view.items.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(view.items[1]).toMatchObject({ kind: "image", needsPalette: true, palette: [], caption: "Share sheet", projectIds: [] });
    expect(view.projects.map((project) => project.title)).toEqual([
      "Monsoon, reworked in khadi",
      "Kolam, knitted",
      "Kora cotton, woven",
    ]);
    expect(shareView(tables, aditi, []).items).toEqual([]);
  });
});

describe("Studio pictures", () => {
  it("carry the description, else the title, for their alt text", () => {
    const view = workbenchProjectView(t, aditi, ID.project.monsoon);
    const references = view?.references ?? [];
    expect(references.find((picture) => picture.id === ID.item.sketchbookScan)?.alt).toBe(
      "Pencil sketch of look 3, an A-line khadi dress",
    );
    expect(references.find((picture) => picture.id === ID.item.lateriteWall)?.alt).toBe("Laterite wall after rain");
    expect(references.find((picture) => picture.id === ID.item.ajrakh)?.alt).toBeNull();
  });
});

describe("Made from this project", () => {
  it("labels a saved ad from its settings, and lists the portfolio PDF once the project is published", () => {
    expect(assetLabel({ kind: "motion_ad", settings: { text: "Monsoon", format: "reel", length_s: 10 } })).toBe("Monsoon, Reel 10 s");
    expect(assetLabel({ kind: "motion_ad", settings: { text: "  ", format: "square", length_s: 6 } })).toBe("Motion ad, Square 6 s");
    expect(assetLabel({ kind: "reel", settings: {} })).toBe("Reel");
    const made = workbenchProjectView(t, aditi, ID.project.monsoon)?.madeFrom ?? [];
    // The seed has no generated assets (the two demo rows that never finished are gone).
    expect(made.map((row) => [row.label, row.status, row.removable])).toEqual([["Portfolio PDF", "Ready", false]]);
  });
});

describe("palettePulledFrom", () => {
  it("takes the most used names first, each once, at most five", () => {
    const pulled = palettePulledFrom([
      { palette: [{ name: "Indigo", hex: "#2E3A87" }, { name: "Rust", hex: "#8E4A2A" }] },
      { palette: [{ name: "Rust", hex: "#904B2B" }, { name: "Sand", hex: "#D9C3A0" }] },
      { palette: [{ name: "Moss", hex: "#2F3B2C" }, { name: "Kora", hex: "#D2B48C" }, { name: "Charcoal", hex: "#3B3F43" }, { name: "Ivory", hex: "#F4EFE3" }] },
    ]);
    expect(pulled.map((color) => color.name)).toEqual(["Rust", "Indigo", "Moss", "Sand", "Kora"]);
    // Rust keeps the hex of the picture where it leads.
    expect(pulled[0].hex).toBe("#904B2B");
    expect(palettePulledFrom([{ palette: [] }])).toEqual([]);
  });

  it("fills the generator's strip when the project has no palette of its own", () => {
    const tables = buildSeed();
    const owner = studentOf(tables, "aditirao");
    const monsoon = tables.projects.find((project) => project.id === ID.project.monsoon)!;
    expect(generatorView(tables, owner, monsoon.id)?.project.palette).toEqual(monsoon.palette);
    monsoon.palette = [];
    const view = generatorView(tables, owner, monsoon.id);
    const pulled = view?.project.palette ?? [];
    expect(pulled.length).toBe(5);
    expect(new Set(pulled.map((color) => color.name)).size).toBe(5);
    // Every color is one of the project's pictures' own.
    const own = (view?.files ?? []).flatMap((file) => tables.items.find((item) => item.id === file.id)?.palette ?? []);
    for (const color of pulled) expect(own).toContainEqual(color);
    // The switcher's own refs are unchanged.
    expect(view?.projects.find((project) => project.id === monsoon.id)?.palette).toEqual([]);
  });
});
