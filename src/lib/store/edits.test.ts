import { beforeEach, describe, expect, it } from "vitest";
import { portfolioView, projectPageView } from "../data/public";
import { studentOf, swatchbookView, todayView, workbenchProjectView } from "../data/studio";
import { ID } from "../mock";
import type { Profile } from "../types";
import {
  addItem,
  attachableItem,
  attachImage,
  createProject,
  editItemDetails,
  EditError,
  linkItem,
  MAX_TAGS,
  moveProjectToFront,
  placeItem,
  publishProject,
  renameProject,
  saveTechPack,
  setChecklistItem,
  setItemPalette,
  setStageBody,
  setStageDone,
  setTemplate,
  slugify,
  tagItem,
  unpublishProject,
  type EditContext,
} from "./edits";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// The Studio's edits on a fresh copy of the seed, read back through the same builders the
// pages use, so a change is checked where the student and the public would see it.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-02T10:00:00.000Z", newId: () => `test-${++ids}` };

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

describe("slugify", () => {
  it("makes an address from a title", () => {
    expect(slugify("Monsoon, reworked in khadi")).toBe("monsoon-reworked-in-khadi");
    expect(slugify("Ajrakh: résist & dye")).toBe("ajrakh-resist-dye");
    expect(slugify("!!!")).toBe("project");
  });
});

describe("createProject", () => {
  it("adds the project last, with its discipline's stages", () => {
    const project = createProject(t, kabir, { title: "  Denim   rework ", color: "#3d4f6b" }, ctx);
    expect(project).toMatchObject({ title: "Denim rework", slug: "denim-rework", color: "#3D4F6B", status: "active" });
    const stages = t.project_stages.filter((stage) => stage.project_id === project.id);
    expect(stages.map((stage) => stage.stage)).toEqual([
      "brief",
      "research",
      "concept",
      "ideation",
      "range",
      "materials",
      "fit",
      "techpack",
      "final",
    ]);
    const own = t.projects.filter((candidate) => candidate.owner_id === kabir.id);
    expect(Math.max(...own.map((candidate) => candidate.sort_order))).toBe(project.sort_order);
  });

  it("keeps slugs unique per student and refuses an empty name", () => {
    const first = createProject(t, aditi, { title: "Kolam, knitted", color: "#2E3A87" }, ctx);
    expect(first.slug).toBe("kolam-knitted-2");
    expect(() => createProject(t, aditi, { title: "   ", color: "#2E3A87" }, ctx)).toThrow(EditError);
    expect(() => createProject(t, aditi, { title: "Ok", color: "red" }, ctx)).toThrow(EditError);
  });
});

describe("stage edits", () => {
  it("saves the template's list with the first tick", () => {
    const project = createProject(t, aditi, { title: "Kalamkari study", color: "#2F3B2C" }, ctx);
    const before = workbenchProjectView(t, aditi, project.id)?.stages[1].checklist ?? [];
    setChecklistItem(t, aditi, project.id, "research", 0, true, ctx);
    const after = workbenchProjectView(t, aditi, project.id)?.stages[1].checklist ?? [];
    expect(after.map((item) => item.label)).toEqual(before.map((item) => item.label));
    expect(after.map((item) => item.done)).toEqual(before.map((_, index) => index === 0));
    expect(() => setChecklistItem(t, aditi, project.id, "research", 99, true, ctx)).toThrow(EditError);
  });

  it("moves the current stage on when one is marked done", () => {
    const project = createProject(t, aditi, { title: "Kalamkari study", color: "#2F3B2C" }, ctx);
    setStageDone(t, aditi, project.id, "brief", true, ctx);
    const view = workbenchProjectView(t, aditi, project.id);
    expect(view?.stages[0].status).toBe("done");
    // The list it showed stays with it.
    expect(view?.stages[0].checklist.length).toBeGreaterThan(0);
    expect(view?.initialStage).toBe("research");
    setStageDone(t, aditi, project.id, "brief", false, ctx);
    expect(workbenchProjectView(t, aditi, project.id)?.initialStage).toBe("brief");
  });

  it("only touches the student's own projects", () => {
    expect(() => setStageDone(t, kabir, ID.project.monsoon, "brief", true, ctx)).toThrow(EditError);
    expect(() => renameProject(t, kabir, ID.project.monsoon, "Mine now", ctx)).toThrow(EditError);
    expect(() => setStageBody(t, aditi, ID.project.monsoon, "nope", "Text", ctx)).toThrow(EditError);
  });
});

describe("publishing", () => {
  it("needs a brief and a final look, then shows the project on the portfolio", () => {
    const project = createProject(t, aditi, { title: "Kalamkari study", color: "#2F3B2C" }, ctx);
    expect(() => publishProject(t, aditi, project.id, ctx)).toThrow("Add a brief and a final look before you publish.");

    setStageBody(t, aditi, project.id, "brief", "A study of pen kalamkari from Srikalahasti.", ctx);
    expect(() => publishProject(t, aditi, project.id, ctx)).toThrow("Add a final look before you publish.");

    const look = addItem(t, aditi, { kind: "image", source: "upload", storage_path: `${aditi.id}/look.jpg` }, ctx);
    expect(linkItem(t, aditi, look.id, project.id, "final", ctx)).toBe(true);
    publishProject(t, aditi, project.id, ctx);

    const page = projectPageView(t, "aditirao", "kalamkari-study");
    expect(page?.project.title).toBe("Kalamkari study");
    // A published page loads its pictures from the portfolio copies, never the Studio's own files.
    expect(page?.project.hero.src).toBe(`/api/portfolio/${aditi.id}/${project.id}/look.jpg`);
    expect(page?.chapters.map((chapter) => chapter.stage)).toEqual(["brief", "final"]);
    expect(portfolioView(t, "aditirao")?.projects.map((card) => card.title)).toContain("Kalamkari study");

    unpublishProject(t, aditi, project.id, ctx);
    expect(projectPageView(t, "aditirao", "kalamkari-study")).toBeNull();
  });

  it("renames without moving the published page", () => {
    renameProject(t, aditi, ID.project.monsoon, "Monsoon, in khadi", ctx);
    expect(projectPageView(t, "aditirao", "monsoon-reworked-in-khadi")?.project.title).toBe("Monsoon, in khadi");
  });

  it("puts a project first on the portfolio", () => {
    const lead = () => portfolioView(t, "aditirao")?.projects[0].title;
    expect(lead()).toBe("Monsoon, reworked in khadi");
    const kora = t.projects.find((project) => project.slug === "kora-cotton-woven");
    moveProjectToFront(t, aditi, kora!.id, ctx);
    expect(lead()).toBe("Kora cotton, woven");
    expect(todayView(t, aditi).projects[0].title).toBe("Kora cotton, woven");
  });

  it("keeps the generator's template", () => {
    setTemplate(t, aditi, ID.project.monsoon, "zine", ctx);
    expect(t.projects.find((project) => project.id === ID.project.monsoon)?.template).toBe("zine");
    expect(() => setTemplate(t, aditi, ID.project.monsoon, "comic", ctx)).toThrow(EditError);
  });
});

describe("items", () => {
  it("saves a capture to the Swatchbook and a project's references", () => {
    const note = addItem(t, aditi, { kind: "note", note: "Ask about mordants", source: "upload" }, ctx);
    expect(swatchbookView(t, aditi).items[0]).toMatchObject({ id: note.id, kind: "note", imageSrc: null });
    expect(linkItem(t, aditi, note.id, ID.project.kolam, null, ctx)).toBe(true);
    expect(linkItem(t, aditi, note.id, ID.project.kolam, null, ctx)).toBe(false);
    expect(workbenchProjectView(t, aditi, ID.project.kolam)?.references.map((picture) => picture.id)).toContain(note.id);
    expect(() => linkItem(t, kabir, note.id, ID.project.kolam, null, ctx)).toThrow(EditError);
  });

  it("tags an item once", () => {
    const card = swatchbookView(t, aditi).items[0];
    expect(tagItem(t, aditi, card.id, "Someday")).toBe(true);
    expect(tagItem(t, aditi, card.id, " Someday ")).toBe(false);
    expect(swatchbookView(t, aditi).items[0].tags).toContain("Someday");
  });

  it("lands a new card on the table within its limits", () => {
    const card = addItem(t, aditi, { kind: "note", note: "Off the edge", source: "upload", canvas: { x: -5000, y: 40.6, rotation: 720 } }, ctx);
    expect(card).toMatchObject({ canvas_x: 0, canvas_y: 41, canvas_rotation: 15 });
  });

  it("keeps a card where it was moved on the cutting table", () => {
    const card = swatchbookView(t, aditi).items[0];
    placeItem(t, aditi, card.id, { x: 512.4, y: -20, rotation: 40 });
    expect(swatchbookView(t, aditi).items.find((item) => item.id === card.id)).toMatchObject({
      x: 512,
      y: 0,
      rotation: 15,
    });
  });
});

describe("palettes and details", () => {
  const madder = { name: "Madder red", hex: "#943128" };
  const indigo = { name: "Indigo", hex: "#2e3883" };

  it("saves a picture's palette with its names first in the tags", () => {
    const item = addItem(
      t,
      aditi,
      {
        kind: "image",
        source: "upload",
        storage_path: `${aditi.id}/test.jpg`,
        palette: [madder, indigo, { name: "Bad", hex: "red" }, { ...madder, hex: "#8E3328" }],
        tags: ["Someday", "Indigo"],
        title: "  Test   block print ",
        alt_text: " Red and indigo blocks on khadi ",
      },
      ctx,
    );
    expect(item.palette).toEqual([madder, { name: "Indigo", hex: "#2E3883" }]);
    expect(item.tags).toEqual(["Madder red", "Indigo", "Someday"]);
    expect(item).toMatchObject({ title: "Test block print", alt_text: "Red and indigo blocks on khadi" });
    const card = swatchbookView(t, aditi).items.find((view) => view.id === item.id);
    expect(card).toMatchObject({ color: "#943128", altText: "Red and indigo blocks on khadi", needsPalette: false });
  });

  it("keeps palettes and descriptions to pictures", () => {
    const link = addItem(
      t,
      aditi,
      { kind: "link", source: "web", url: "https://example.com/a", palette: [madder], alt_text: "Nope" },
      ctx,
    );
    expect(link).toMatchObject({ palette: [], alt_text: null, tags: [] });
  });

  it("edits a picture's title, description and note, and clears them", () => {
    const wall = ID.item.lateriteWall;
    editItemDetails(t, aditi, wall, { alt_text: "A laterite wall, dark after rain", note: "Line 1\r\nLine 2 " });
    expect(swatchbookView(t, aditi).items.find((item) => item.id === wall)).toMatchObject({
      title: "Laterite wall after rain",
      altText: "A laterite wall, dark after rain",
      note: "Line 1\nLine 2",
    });
    // The public mood board reads the description out, before the title.
    const mood = projectPageView(t, "aditirao", "monsoon-reworked-in-khadi")?.chapters.find((c) => c.stage === "mood");
    expect(mood?.pictures.find((picture) => picture.id === wall)?.alt).toBe("A laterite wall, dark after rain");

    editItemDetails(t, aditi, wall, { title: "", alt_text: null });
    const cleared = t.items.find((item) => item.id === wall);
    expect(cleared).toMatchObject({ title: null, alt_text: null, note: "Line 1\nLine 2" });
    expect(editItemDetails(t, aditi, wall, { title: "x".repeat(500) }).title).toHaveLength(200);
  });

  it("keeps a note's text and only touches the student's own items", () => {
    expect(() => editItemDetails(t, aditi, ID.item.bagruNote, { note: "  " })).toThrow("Write the note first.");
    expect(editItemDetails(t, aditi, ID.item.bagruNote, { note: "Test mordant first", alt_text: "Ignored" })).toMatchObject({
      note: "Test mordant first",
      alt_text: null,
    });
    expect(() => editItemDetails(t, kabir, ID.item.lateriteWall, { title: "Mine" })).toThrow(EditError);
  });

  it("fills in a palette once, with the size the browser read", () => {
    const shared = addItem(t, aditi, { kind: "image", source: "share_sheet", storage_path: `${aditi.id}/s.jpg` }, ctx);
    expect(swatchbookView(t, aditi).items.find((item) => item.id === shared.id)?.needsPalette).toBe(true);
    expect(shared).toMatchObject({ width: 1600, height: 2000 });
    expect(setItemPalette(t, aditi, shared.id, [indigo], { width: 3024, height: 4032 })).toBe(true);
    expect(shared).toMatchObject({ palette: [{ name: "Indigo", hex: "#2E3883" }], tags: ["Indigo"], width: 3024, height: 4032 });
    expect(swatchbookView(t, aditi).items.find((item) => item.id === shared.id)?.needsPalette).toBe(false);
    // Once only: a palette that is there stays.
    expect(setItemPalette(t, aditi, shared.id, [madder])).toBe(false);
    expect(shared.palette[0].name).toBe("Indigo");
    // Never for notes, others' items, unknown ids or an empty palette.
    expect(setItemPalette(t, aditi, ID.item.bagruNote, [madder])).toBe(false);
    expect(setItemPalette(t, kabir, shared.id, [madder])).toBe(false);
    expect(setItemPalette(t, aditi, "nope", [madder])).toBe(false);
    const other = addItem(t, aditi, { kind: "image", source: "upload", storage_path: `${aditi.id}/o.jpg` }, ctx);
    expect(setItemPalette(t, aditi, other.id, [{ name: "Bad", hex: "nope" }])).toBe(false);
  });

  it("adds the picture to a link saved without one, keeping its credit", () => {
    const link = addItem(
      t,
      aditi,
      {
        kind: "link",
        source: "pinterest",
        source_label: "Test pinner",
        url: "https://www.pinterest.com/pin/123456789/",
        title: "Test ajrakh",
        tags: ["Someday"],
      },
      ctx,
    );
    const picture = attachImage(t, aditi, link.id, {
      storage_path: `${aditi.id}/${link.id}.jpg`,
      width: 736,
      height: 1104,
      palette: [madder],
    });
    expect(picture).toMatchObject({
      kind: "image",
      url: "https://www.pinterest.com/pin/123456789/",
      source: "pinterest",
      source_label: "Test pinner",
      title: "Test ajrakh",
      width: 736,
      height: 1104,
      tags: ["Madder red", "Someday"],
    });
    expect(() => attachImage(t, aditi, link.id, { storage_path: "x" })).toThrow("That item has its picture already.");
    expect(() => attachableItem(t, kabir, link.id)).toThrow(EditError);
    expect(() => attachableItem(t, aditi, ID.item.bagruNote)).toThrow(EditError);
  });

  it("never drops the student's own tags to make room for color names", () => {
    const own = Array.from({ length: MAX_TAGS }, (_, n) => `Test tag ${n + 1}`);
    const five = [madder, indigo, { name: "Raw khadi", hex: "#E3D6BC" }, { name: "Charcoal", hex: "#333333" }, { name: "Turmeric", hex: "#D9A21B" }];
    // A picture saved without a palette, tagged up to the limit, then filled in.
    const shared = addItem(t, aditi, { kind: "image", source: "share_sheet", storage_path: `${aditi.id}/t.jpg`, tags: own.slice(0, 2) }, ctx);
    for (const tag of own.slice(2)) expect(tagItem(t, aditi, shared.id, tag)).toBe(true);
    expect(shared.tags).toEqual(own);
    expect(setItemPalette(t, aditi, shared.id, five)).toBe(true);
    expect(shared.tags).toEqual([...shared.palette.map((color) => color.name), ...own]);
    expect(shared.tags.length).toBeGreaterThan(MAX_TAGS);

    // The same for a link given its picture.
    const link = addItem(t, aditi, { kind: "link", source: "web", url: "https://example.com/b", tags: own }, ctx);
    attachImage(t, aditi, link.id, { storage_path: `${aditi.id}/l.jpg`, palette: five });
    expect(link.tags.slice(link.palette.length)).toEqual(own);
  });

  it("keeps MAX_TAGS of the student's own tags, the color names on top", () => {
    const many = Array.from({ length: MAX_TAGS + 3 }, (_, n) => `Test tag ${n + 1}`);
    const item = addItem(t, aditi, { kind: "image", source: "upload", storage_path: `${aditi.id}/m.jpg`, palette: [madder], tags: ["Madder red", ...many] }, ctx);
    expect(item.tags).toEqual(["Madder red", ...many.slice(0, MAX_TAGS)]);
    // A tag past the limit is refused in words; one it has already is not an error.
    expect(() => tagItem(t, aditi, item.id, "Someday")).toThrow(`An item keeps ${MAX_TAGS} tags at most.`);
    expect(tagItem(t, aditi, item.id, "Test tag 1")).toBe(false);
  });
});

describe("saveTechPack", () => {
  it("creates a pack the first time and replaces it after", () => {
    const project = createProject(t, kabir, { title: "Denim rework", color: "#3D4F6B" }, ctx);
    const input = {
      look_name: "Look 1, the chore coat",
      sizes: ["S", "M", "M", " L "],
      sample_size: "XL",
      measurements: [{ code: "A", name: "Chest", values: { S: 104, M: 109 }, tolerance: 1 }],
      bom: [],
      flats: { front: "not-an-item", back: null, callouts: [] },
    };
    const first = saveTechPack(t, kabir, project.id, input, ctx);
    expect(first).toMatchObject({ sizes: ["S", "M", "L"], sample_size: "M", flats: { front: null } });
    const second = saveTechPack(t, kabir, project.id, { ...input, look_name: "Look 1, the work jacket" }, ctx);
    expect(second.id).toBe(first.id);
    expect(t.tech_packs.filter((pack) => pack.project_id === project.id)).toHaveLength(1);
    expect(() => saveTechPack(t, kabir, project.id, { ...input, sizes: [] }, ctx)).toThrow(EditError);
  });
});
