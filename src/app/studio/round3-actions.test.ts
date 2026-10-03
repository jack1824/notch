import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Round 3's server actions: their input checks (public endpoints, whatever a page sends) and a
// pass through each to the store. On a store in a temporary folder, as the default student
// (no request, so no persona cookie).

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const INVALID = { ok: false, error: "Something in that change was not valid." };

let dir: string;
let actions: typeof import("./actions");
let stages: typeof import("./stage-actions");
let settings: typeof import("./settings/actions");
let calendar: typeof import("./calendar-actions");
let dev: typeof import("@/app/dev/actions");
let fit: typeof import("./workbench/[projectId]/fit/actions");
let db: typeof import("@/lib/store/db");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-round3-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  actions = await import("./actions");
  stages = await import("./stage-actions");
  settings = await import("./settings/actions");
  calendar = await import("./calendar-actions");
  dev = await import("@/app/dev/actions");
  fit = await import("./workbench/[projectId]/fit/actions");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

async function newProject(title = "Round three actions") {
  const created = await actions.createProject({ title, color: "#2F3B2C" });
  if (!created.ok) throw new Error(created.error);
  return created.value.id;
}

describe("project actions", () => {
  it("checks details, saves them, finishes and deletes a project", async () => {
    const id = await newProject();
    expect(await actions.updateProjectDetails("", { title: "x" })).toEqual(INVALID);
    expect(await actions.updateProjectDetails(id, { lookCount: 1.5 })).toEqual(INVALID);
    expect(await actions.updateProjectDetails(id, { dueDate: "x".repeat(30) })).toEqual(INVALID);
    expect(await actions.updateProjectDetails(id, { color: "blue" })).toEqual({ ok: false, error: "Choose a color for the project." });
    expect(await actions.updateProjectDetails(id, { description: "One line", dueDate: "2026-11-20", lookCount: 5 })).toEqual({ ok: true, value: null });
    expect((await db.readTables()).projects.find((project) => project.id === id)).toMatchObject({ description: "One line", due_date: "2026-11-20", look_count: 5 });
    expect(await actions.updateProjectDetails(id, { lookCount: 0 })).toEqual({ ok: true, value: null });
    expect((await db.readTables()).projects.find((project) => project.id === id)?.look_count).toBeNull();
    expect(await actions.setProjectFinished(id, "yes" as never)).toEqual(INVALID);
    expect(await actions.setProjectFinished(id, true)).toEqual({ ok: true, value: null });
    expect((await db.readTables()).projects.find((project) => project.id === id)?.status).toBe("archived");
    expect(await actions.saveStageTitle(id, "Brief!", "x")).toEqual(INVALID);
    expect(await actions.saveStageTitle(id, "brief", "A title")).toEqual({ ok: true, value: null });
    expect(await actions.deleteProject(id)).toEqual({ ok: true, value: { title: "Round three actions" } });
    expect((await db.readTables()).projects.some((project) => project.id === id)).toBe(false);
    expect(await actions.deleteProject(id)).toEqual({ ok: false, error: "That project is not in your Studio." });
  });

  it("adds, moves and removes pictures, with their limits", async () => {
    const id = await newProject("Pictures");
    const t = await db.readTables();
    const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
    const images = t.items.filter((item) => item.owner_id === owner.id && item.kind === "image").slice(0, 2).map((item) => item.id);
    expect(await actions.addItemsToProject([], id, null)).toEqual(INVALID);
    expect(await actions.addItemsToProject([images[0], images[0]], id, null)).toEqual(INVALID);
    expect(await actions.addItemsToProject(Array.from({ length: 51 }, (_, i) => `id-${i}`), id, null)).toEqual(INVALID);
    expect(await actions.addItemsToProject(images, id, "Final")).toEqual(INVALID);
    expect(await actions.addItemsToProject(images, id, "final")).toEqual({ ok: true, value: { added: 2, already: 0, refused: 0 } });
    expect(await actions.moveItemInProject(images[1], id, "final", 501)).toEqual(INVALID);
    expect(await actions.moveItemInProject(images[1], id, "final", 0)).toEqual({ ok: true, value: null });
    expect((await db.readTables()).projects.find((project) => project.id === id)?.hero_item_id).toBe(images[1]);
    expect(await actions.removeItemFromProject(images[1], id, "final")).toEqual({ ok: true, value: { removed: true } });
    expect(await actions.removeProjectPaletteColor(id, "red")).toEqual(INVALID);
    expect(await actions.lockProjectPalette(id)).toEqual({ ok: false, error: "Add pictures to this stage first. Their colors make the palette." });
  });

  it("previews and deletes an item, and tags it Someday", async () => {
    const note = await actions.saveTextItem({ kind: "note", note: "Delete me" });
    if (!note.ok) throw new Error(note.error);
    expect(await actions.setSomeday(note.value.id, true)).toEqual({ ok: true, value: { changed: true } });
    expect(await actions.setSomeday(note.value.id, "x" as never)).toEqual(INVALID);
    const preview = await actions.itemDeletionPreview(note.value.id);
    expect(preview).toMatchObject({ ok: true, value: { kind: "note", projects: [], deletes: { repeats: 0, colorways: 0 } } });
    expect(await actions.itemDeletionPreview("")).toEqual(INVALID);
    expect(await actions.itemDeletionPreview("missing")).toEqual({ ok: false, error: "That item is not in your Swatchbook." });
    expect(await actions.deleteItem(note.value.id)).toEqual({ ok: true, value: null });
    expect((await db.readTables()).items.some((item) => item.id === note.value.id)).toBe(false);
  });

  it("keeps a fitting's other photos in their places when one is deleted", async () => {
    const id = await newProject("Fittings");
    const t = await db.readTables();
    const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
    const [front, side, back] = t.items.filter((item) => item.owner_id === owner.id && item.kind === "image").slice(-3).map((item) => item.id);
    const fields = { fitted_on: "2026-10-01", photo_item_ids: [front, side, back], issues: "", changes: "", next_steps: "" };
    const logged = await fit.logFittingAction(id, { ...fields, look_no: 1 });
    if (!logged.ok) throw new Error(logged.error);
    expect(await actions.deleteItem(front)).toEqual({ ok: true, value: null });
    const slots = (await db.readTables()).fittings.find((fitting) => fitting.id === logged.value.id)?.photo_item_ids;
    expect(slots).toEqual([null, side, back]);
    // The sheet sends every slot back as it is, a notes change with them.
    expect(await fit.updateFittingAction(logged.value.id, { ...fields, photo_item_ids: [null, side, back], issues: "Hem dips at the back" })).toEqual({ ok: true, value: null });
    expect((await db.readTables()).fittings.find((fitting) => fitting.id === logged.value.id)).toMatchObject({ photo_item_ids: [null, side, back], issues: "Hem dips at the back" });
    // A middle view taken out leaves its place empty; trailing empty places are dropped.
    expect(await fit.updateFittingAction(logged.value.id, { ...fields, photo_item_ids: [null, null, back] })).toEqual({ ok: true, value: null });
    expect(await fit.updateFittingAction(logged.value.id, { ...fields, photo_item_ids: [side, null, null] })).toEqual({ ok: true, value: null });
    expect((await db.readTables()).fittings.find((fitting) => fitting.id === logged.value.id)?.photo_item_ids).toEqual([side]);
    expect(await fit.updateFittingAction(logged.value.id, { ...fields, photo_item_ids: [""] })).toEqual(INVALID);
  });
});

describe("stage actions", () => {
  it("checks keys and positions, and edits the stages", async () => {
    const id = await newProject("Stages");
    expect(await stages.addStage(id, "x".repeat(201))).toEqual(INVALID);
    expect(await stages.addStage(id, "Toile trials", "Not a key")).toEqual(INVALID);
    const added = await stages.addStage(id, "Toile trials");
    expect(added).toMatchObject({ ok: true, value: { key: "toile_trials" } });
    expect(await stages.moveStage(id, "toile_trials", 0)).toEqual(INVALID);
    expect(await stages.moveStage(id, "toile_trials", 2)).toEqual({ ok: true, value: { position: 2 } });
    expect(await stages.moveStageBy(id, "toile_trials", "earlier")).toEqual({ ok: false, error: "That stage cannot move further." });
    expect(await stages.moveStageBy(id, "toile_trials", "sideways" as never)).toEqual(INVALID);
    expect(await stages.renameStage(id, "toile_trials", "Toiles")).toEqual({ ok: true, value: null });
    expect(await stages.skipStage(id, "brief", true)).toMatchObject({ ok: false });
    expect(await stages.addChecklistItems(id, "toile_trials", [])).toEqual(INVALID);
    expect(await stages.addChecklistItems(id, "toile_trials", ["Cut the toile"])).toEqual({ ok: true, value: null });
    expect(await stages.removeChecklistItem(id, "toile_trials", 0, "Cut the toile")).toEqual({ ok: true, value: null });
    expect(await stages.removeChecklistItem(id, "toile_trials", -1)).toEqual(INVALID);
    expect(await stages.removeStage(id, "toile_trials")).toEqual({ ok: true, value: { label: "Toiles", movedToReferences: 0 } });
  });
});

describe("settings and calendar actions", () => {
  it("saves the profile, branch and theme, refusing bad input", async () => {
    expect(await settings.savePortfolioTheme("blue")).toEqual(INVALID);
    expect(await settings.savePortfolioTheme("dark")).toEqual({ ok: true, value: null });
    expect(await settings.saveDiscipline("leather_design")).toEqual({ ok: false, error: "That branch is not open yet." });
    expect(await settings.saveProfile({ fullName: "x".repeat(201) })).toEqual(INVALID);
    expect(await settings.saveProfile({ city: "Chennai", instagram: "@aditi.prints" })).toEqual({ ok: true, value: null });
    const aditi = (await db.readTables()).profiles.find((profile) => profile.username === "aditirao");
    expect(aditi).toMatchObject({ city: "Chennai", instagram: "aditi.prints", portfolio_theme: "dark" });
  });

  it("adds, edits and removes a date", async () => {
    expect(await calendar.addCalendarEntry({ title: "Crit", kind: "brand" as never, date: null })).toEqual(INVALID);
    const added = await calendar.addCalendarEntry({ title: "Crit", kind: "personal", date: "2026-11-02" });
    if (!added.ok) throw new Error(added.error);
    expect(await calendar.updateCalendarEntry(added.value.id, { title: "Crit", kind: "industry", date: null })).toEqual({ ok: true, value: null });
    expect(await calendar.removeCalendarEntry(added.value.id)).toEqual({ ok: true, value: null });
    expect(await calendar.removeCalendarEntry("")).toEqual(INVALID);
  });
});

describe("/dev actions", () => {
  it("creates an empty test student and clears recorded visits", async () => {
    const created = await dev.createTestStudent({ fullName: "Test Student", discipline: "fashion_design" });
    expect(created).toEqual({ ok: true, value: { username: "teststudent" } });
    expect(await dev.createTestStudent({ fullName: "Test", discipline: "leather_design" })).toEqual({ ok: false, error: "That branch is not open yet." });
    expect((await db.readTables()).events.length).toBeGreaterThan(0);
    const cleared = await dev.clearVisits();
    expect(cleared.ok).toBe(true);
    expect((await db.readTables()).events).toEqual([]);
  });
});
