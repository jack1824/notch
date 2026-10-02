import { beforeEach, describe, expect, it } from "vitest";
import { portfolioView, projectPageView } from "../data/public";
import { studentOf, swatchbookView, todayView, workbenchProjectView } from "../data/studio";
import { ID } from "../mock";
import type { Profile } from "../types";
import {
  addItem,
  createProject,
  EditError,
  linkItem,
  moveProjectToFront,
  placeItem,
  publishProject,
  renameProject,
  saveTechPack,
  setChecklistItem,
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
    expect(page?.project.hero.src).toBe(`/api/files/${aditi.id}/look.jpg`);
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
