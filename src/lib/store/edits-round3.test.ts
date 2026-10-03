import { beforeEach, describe, expect, it } from "vitest";
import { projectPageView } from "../data/public";
import { shellView, studentOf, swatchbookView, todayView, workbenchProjectView } from "../data/studio";
import { ID } from "../mock";
import type { Profile } from "../types";
import {
  addItem,
  clearItemCutout,
  createProject,
  EditError,
  linkItem,
  linkItems,
  lockPaletteFromStage,
  moveLinkedItem,
  publishProject,
  removePaletteColor,
  replaceItemImage,
  setItemCutout,
  setProjectStatus,
  setStageBody,
  setStageTitle,
  SOMEDAY_TAG,
  tagItem,
  unlinkItem,
  untagItem,
  updateProjectDetails,
  type EditContext,
} from "./edits";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// Round 3's core edits (M6): project details, finishing, chapter titles, pictures in a stage
// (add many, remove, reorder, the cover), the mood board palette, Someday, a picture's new
// file and its cut-out. On a fresh copy of the seed, read back through the screens' builders.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `r3-${++ids}` };

beforeEach(() => {
  t = buildSeed(new Date("2026-10-03T10:00:00Z"));
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

/** A new project of Aditi's with a brief and two final looks, published. */
function publishedProject() {
  const project = createProject(t, aditi, { title: "Round three", color: "#2F3B2C" }, ctx);
  setStageBody(t, aditi, project.id, "brief", "A brief.", ctx);
  const one = addItem(t, aditi, { kind: "image", source: "upload", storage_path: `${aditi.id}/one.jpg`, title: "Look one" }, ctx);
  const two = addItem(t, aditi, { kind: "image", source: "upload", storage_path: `${aditi.id}/two.jpg`, title: "Look two" }, ctx);
  linkItem(t, aditi, one.id, project.id, "final", ctx);
  linkItem(t, aditi, two.id, project.id, "final", ctx);
  publishProject(t, aditi, project.id, ctx);
  return { project, one, two };
}

describe("createProject", () => {
  it("shows the AI log on the public page by default", () => {
    expect(createProject(t, aditi, { title: "AI log default", color: "#2F3B2C" }, ctx).show_ai_log).toBe(true);
  });
});

describe("updateProjectDetails", () => {
  it("changes each field sent, keeps the slug, and leaves the others", () => {
    const before = t.projects.find((project) => project.id === ID.project.kolam)!;
    const slug = before.slug;
    const project = updateProjectDetails(
      t,
      aditi,
      ID.project.kolam,
      { title: "  Kolam,  knitted again ", description: "A line", color: "#8e3328", due_date: "2026-11-20", look_count: 5 },
      ctx,
    );
    expect(project).toMatchObject({ title: "Kolam, knitted again", description: "A line", color: "#8E3328", due_date: "2026-11-20", look_count: 5, slug });
    updateProjectDetails(t, aditi, ID.project.kolam, { due_date: null, look_count: null, description: "" }, ctx);
    expect(project).toMatchObject({ due_date: null, look_count: null, description: "", title: "Kolam, knitted again" });
    expect(todayView(t, aditi).projects.find((row) => row.id === ID.project.kolam)?.title).toBe("Kolam, knitted again");
  });

  it("refuses bad values with a sentence and changes nothing", () => {
    const project = t.projects.find((candidate) => candidate.id === ID.project.kolam)!;
    const before = structuredClone(project);
    expect(() => updateProjectDetails(t, aditi, project.id, { title: "New", color: "red" }, ctx)).toThrow("Choose a color for the project.");
    expect(() => updateProjectDetails(t, aditi, project.id, { due_date: "2026-02-30" }, ctx)).toThrow("Enter the due date as a date, like 2026-10-14.");
    expect(() => updateProjectDetails(t, aditi, project.id, { look_count: 61 }, ctx)).toThrow("Plan between 1 and 60 looks, or leave it empty.");
    expect(() => updateProjectDetails(t, aditi, project.id, { look_count: 2.5 }, ctx)).toThrow(EditError);
    expect(() => updateProjectDetails(t, aditi, project.id, { title: "   " }, ctx)).toThrow("Give the project a name.");
    expect(() => updateProjectDetails(t, kabir, project.id, { title: "Mine" }, ctx)).toThrow("That project is not in your Studio.");
    expect(project).toEqual(before);
  });
});

describe("setProjectStatus", () => {
  it("finishes a project out of Today and the sidebar, keeps its page, and brings it back", () => {
    setProjectStatus(t, aditi, ID.project.monsoon, "archived", ctx);
    expect(todayView(t, aditi).projects.some((row) => row.id === ID.project.monsoon)).toBe(false);
    expect(shellView(t, aditi).projects.some((ref) => ref.id === ID.project.monsoon)).toBe(false);
    expect(swatchbookView(t, aditi).projects.some((ref) => ref.id === ID.project.monsoon)).toBe(false);
    expect(projectPageView(t, "aditirao", "monsoon-reworked-in-khadi")).not.toBeNull();
    expect(workbenchProjectView(t, aditi, ID.project.monsoon)?.project.finished).toBe(true);
    setProjectStatus(t, aditi, ID.project.monsoon, "active", ctx);
    expect(todayView(t, aditi).projects[0].id).toBe(ID.project.monsoon);
    expect(() => setProjectStatus(t, aditi, ID.project.monsoon, "deleted" as never, ctx)).toThrow(EditError);
  });
});

describe("setStageTitle", () => {
  it("sets and clears a chapter title, shown on the public page", () => {
    setStageTitle(t, aditi, ID.project.monsoon, "mood", "  Wet earth,   rust ", ctx);
    expect(projectPageView(t, "aditirao", "monsoon-reworked-in-khadi")?.chapters.find((chapter) => chapter.stage === "mood")?.title).toBe("Wet earth, rust");
    setStageTitle(t, aditi, ID.project.monsoon, "mood", "", ctx);
    expect(t.project_stages.find((stage) => stage.project_id === ID.project.monsoon && stage.stage === "mood")?.title).toBeNull();
    expect(() => setStageTitle(t, aditi, ID.project.monsoon, "nope", "x", ctx)).toThrow("That stage is not in this project.");
  });
});

describe("pictures in a stage", () => {
  it("keeps the cover on the first final look as pictures are removed and moved", () => {
    const { project, one, two } = publishedProject();
    expect(project.hero_item_id).toBe(one.id);
    moveLinkedItem(t, aditi, two.id, project.id, "final", 0, ctx);
    expect(project.hero_item_id).toBe(two.id);
    expect(projectPageView(t, "aditirao", project.slug)?.project.hero.id).toBe(two.id);
    expect(unlinkItem(t, aditi, two.id, project.id, "final", ctx)).toBe(true);
    expect(project.hero_item_id).toBe(one.id);
    expect(unlinkItem(t, aditi, two.id, project.id, "final", ctx)).toBe(false);
    expect(t.project_items.filter((link) => link.project_id === project.id && link.stage === "final").map((link) => link.position)).toEqual([1]);
    expect(() => moveLinkedItem(t, aditi, two.id, project.id, "final", 0, ctx)).toThrow("That picture is not in this stage.");
  });

  it("adds many at once: pictures to a stage, anything to the references, counting what was there", () => {
    const project = createProject(t, aditi, { title: "Picker", color: "#2F3B2C" }, ctx);
    const note = addItem(t, aditi, { kind: "note", source: "upload", note: "An idea" }, ctx);
    const picture = addItem(t, aditi, { kind: "image", source: "upload", storage_path: `${aditi.id}/p.jpg` }, ctx);
    expect(linkItems(t, aditi, [picture.id, note.id], project.id, "research", ctx)).toEqual({ added: 1, already: 0, refused: 1 });
    expect(linkItems(t, aditi, [picture.id, note.id], project.id, null, ctx)).toEqual({ added: 2, already: 0, refused: 0 });
    expect(linkItems(t, aditi, [picture.id], project.id, "research", ctx)).toEqual({ added: 0, already: 1, refused: 0 });
    expect(() => linkItems(t, aditi, [], project.id, null, ctx)).toThrow(EditError);
    expect(() => linkItems(t, aditi, Array.from({ length: 51 }, () => picture.id), project.id, null, ctx)).toThrow("Add up to 50 at a time.");
    expect(() => linkItems(t, kabir, [picture.id], project.id, null, ctx)).toThrow(EditError);
    const view = workbenchProjectView(t, aditi, project.id)!;
    expect(view.picker.find((item) => item.id === picture.id)).toMatchObject({ inReferences: true, stages: ["research"] });
  });
});

describe("the mood board palette", () => {
  it("locks the mood board pictures' colors as the palette, and removes one color", () => {
    const project = createProject(t, aditi, { title: "Palette", color: "#2F3B2C" }, ctx);
    expect(() => lockPaletteFromStage(t, aditi, project.id, ctx)).toThrow("Add pictures to this stage first. Their colors make the palette.");
    const picture = addItem(
      t,
      aditi,
      { kind: "image", source: "upload", storage_path: `${aditi.id}/m.jpg`, palette: [{ name: "Madder red", hex: "#8e3328" }, { name: "Indigo", hex: "#2E3A87" }] },
      ctx,
    );
    linkItem(t, aditi, picture.id, project.id, "mood", ctx);
    expect(workbenchProjectView(t, aditi, project.id)?.moodPalette.map((color) => color.name)).toEqual(["Madder red", "Indigo"]);
    lockPaletteFromStage(t, aditi, project.id, ctx);
    expect(project.palette).toEqual([{ name: "Madder red", hex: "#8E3328" }, { name: "Indigo", hex: "#2E3A87" }]);
    removePaletteColor(t, aditi, project.id, "#8e3328", ctx);
    expect(project.palette.map((color) => color.name)).toEqual(["Indigo"]);
    removePaletteColor(t, aditi, project.id, "#000000", ctx);
    expect(project.palette).toHaveLength(1);
  });
});

describe("Someday", () => {
  it("is the items tagged Someday, on Today, and comes off again", () => {
    const item = addItem(t, aditi, { kind: "note", source: "upload", note: "A collection around Madras checks, but oversized" }, ctx);
    expect(tagItem(t, aditi, item.id, SOMEDAY_TAG)).toBe(true);
    const today = todayView(t, aditi);
    expect(today.somedayItems.map((entry) => entry.id)).toContain(item.id);
    expect(today.someday[0]).toBe("A collection around Madras checks, but oversized");
    expect(today.opportunities).toEqual([]);
    expect(untagItem(t, aditi, item.id, SOMEDAY_TAG)).toBe(true);
    expect(untagItem(t, aditi, item.id, SOMEDAY_TAG)).toBe(false);
    expect(todayView(t, aditi).somedayItems.some((entry) => entry.id === item.id)).toBe(false);
  });
});

describe("a picture's file and cut-out", () => {
  it("replaces the file, keeps the links and title, and names the files to remove", () => {
    const { project, one } = publishedProject();
    setItemCutout(t, aditi, one.id, `${aditi.id}/${one.id}-cutout-aaaa.png`);
    const { item, removed } = replaceItemImage(t, aditi, one.id, {
      storage_path: `${aditi.id}/${one.id}-bbbb.png`,
      width: 800,
      height: 1000,
      palette: [{ name: "Indigo", hex: "#2E3A87" }],
    });
    expect(item).toMatchObject({ title: "Look one", storage_path: `${aditi.id}/${one.id}-bbbb.png`, cutout_path: null, width: 800, palette: [{ name: "Indigo", hex: "#2E3A87" }] });
    expect(item.tags[0]).toBe("Indigo");
    expect(removed).toEqual([`${aditi.id}/one.jpg`, `${aditi.id}/${one.id}-cutout-aaaa.png`]);
    expect(project.hero_item_id).toBe(one.id);
    const note = addItem(t, aditi, { kind: "note", source: "upload", note: "x" }, ctx);
    expect(() => replaceItemImage(t, aditi, note.id, { storage_path: "x" })).toThrow("Only a picture's file can be replaced.");
  });

  it("sets a cut-out the public page shows, and restores the photo", () => {
    const { project, one } = publishedProject();
    expect(setItemCutout(t, aditi, one.id, `${aditi.id}/${one.id}-cutout-1111.png`)).toBeNull();
    expect(setItemCutout(t, aditi, one.id, `${aditi.id}/${one.id}-cutout-2222.png`)).toBe(`${aditi.id}/${one.id}-cutout-1111.png`);
    const hero = projectPageView(t, "aditirao", project.slug)?.project.hero;
    expect(hero).toMatchObject({ cutout: true, src: `/api/portfolio/${aditi.id}/${project.id}/${one.id}-cutout-2222.png` });
    expect(workbenchProjectView(t, aditi, project.id)?.stages.find((stage) => stage.key === "final")?.pictures[0].cutoutSrc).toBe(
      `/api/files/${aditi.id}/${one.id}-cutout-2222.png`,
    );
    expect(() => setItemCutout(t, aditi, one.id, `${kabir.id}/${one.id}-cutout-3.png`)).toThrow("That file is not yours to save.");
    expect(clearItemCutout(t, aditi, one.id)).toBe(`${aditi.id}/${one.id}-cutout-2222.png`);
    expect(projectPageView(t, "aditirao", project.slug)?.project.hero.cutout).toBe(false);
  });
});
