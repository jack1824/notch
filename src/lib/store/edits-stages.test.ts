import { beforeEach, describe, expect, it } from "vitest";
import { chaptersOf } from "../data/public";
import { studentOf, workbenchProjectView } from "../data/studio";
import { stageNotes } from "../ai-server/context";
import type { Profile, Project } from "../types";
import { addItem, createProject, linkItem, setChecklistItem, setStageBody, setStageDone, type EditContext } from "./edits";
import { logAiAction } from "./edits-ai";
import {
  addChecklistItems,
  addStage,
  appendStageNotes,
  MAX_STAGES,
  moveStage,
  moveStageBy,
  removeChecklistItem,
  removeStage,
  renameStage,
  setStageSkipped,
  stageKeyFor,
} from "./edits-stages";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// Stage editing (round 3, M6 and N1) on a new project of Kabir's (Fashion design, 9 stages),
// read back through the Workbench and the public chapters.

let t: Tables;
let kabir: Profile;
let aditi: Profile;
let project: Project;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `st-${++ids}` };

const keys = () => t.project_stages.filter((stage) => stage.project_id === project.id).sort((a, b) => a.position - b.position).map((stage) => stage.stage);
const positions = () => t.project_stages.filter((stage) => stage.project_id === project.id).map((stage) => stage.position).sort((a, b) => a - b);

beforeEach(() => {
  t = buildSeed(new Date("2026-10-03T10:00:00Z"));
  kabir = studentOf(t, "kabirmenon");
  aditi = studentOf(t, "aditirao");
  project = createProject(t, kabir, { title: "Stage test", color: "#2F3B2C" }, ctx);
});

describe("stageKeyFor", () => {
  it("makes a key from the name: accents, other characters, length and collisions", () => {
    expect(stageKeyFor("Toile trials", new Set())).toBe("toile_trials");
    expect(stageKeyFor("Café  visit!", new Set())).toBe("cafe_visit");
    expect(stageKeyFor("!!!", new Set())).toBe("stage");
    expect(stageKeyFor("Toile trials", new Set(["toile_trials", "toile_trials_2"]))).toBe("toile_trials_3");
    const long = stageKeyFor("a".repeat(80), new Set(["a".repeat(34)]));
    expect(long).toMatch(/^[a-z0-9_]{1,40}$/);
  });
});

describe("addStage", () => {
  it("goes before the final stage by default or after the stage given, numbered 1..N", () => {
    const stage = addStage(t, kabir, project.id, { label: "Toile trials" }, ctx);
    expect(stage).toMatchObject({ stage: "toile_trials", is_custom: true, checklist: [], assistant_notes: [] });
    expect(keys().slice(-2)).toEqual(["toile_trials", "final"]);
    addStage(t, kabir, project.id, { label: "Bagru visit", after: "research" }, ctx);
    expect(keys().slice(0, 3)).toEqual(["brief", "research", "bagru_visit"]);
    expect(positions()).toEqual(keys().map((_, index) => index + 1));
    const view = workbenchProjectView(t, kabir, project.id)!;
    expect(view.stages.find((candidate) => candidate.key === "bagru_visit")).toMatchObject({ isCustom: true, canDelete: true, tools: [], templateLabel: null });
    expect(view.stages.find((candidate) => candidate.key === "bagru_visit")?.hint).toMatch(/^A stage you added/);
  });

  it("refuses an empty or taken name and a 17th stage, and never reuses a key", () => {
    expect(() => addStage(t, kabir, project.id, { label: "  " }, ctx)).toThrow("Give the stage a name.");
    expect(() => addStage(t, kabir, project.id, { label: "research" }, ctx)).toThrow("Another stage is already called research.");
    const sample = addStage(t, kabir, project.id, { label: "Dye tests" }, ctx);
    removeStage(t, kabir, project.id, sample.stage, ctx);
    // An AI log row kept the old key: the next "Dye tests" gets a new one, so the log never
    // attaches to a stage it was not run in.
    t.ai_actions.push({ id: "log", owner_id: kabir.id, project_id: project.id, stage: sample.stage } as never);
    expect(addStage(t, kabir, project.id, { label: "Dye tests" }, ctx).stage).toBe("dye_tests_2");
    while (keys().length < MAX_STAGES) addStage(t, kabir, project.id, { label: `Extra ${keys().length}` }, ctx);
    expect(() => addStage(t, kabir, project.id, { label: "One more" }, ctx)).toThrow("A project has 16 stages at most.");
  });
});

describe("renameStage and setStageSkipped", () => {
  it("renames a stage, keeping its key, and the chapter follows", () => {
    setStageBody(t, kabir, project.id, "research", "Notes.", ctx);
    renameStage(t, kabir, project.id, "research", "Research and field notes", ctx);
    expect(keys()).toContain("research");
    expect(chaptersOf(t, project).find((chapter) => chapter.stage === "research")?.label).toBe("Research and field notes");
    expect(() => renameStage(t, kabir, project.id, "research", "Brief", ctx)).toThrow("Another stage is already called Brief.");
    renameStage(t, kabir, project.id, "brief", "The brief", ctx);
  });

  it("skips and brings back a stage, never the brief or the final stage", () => {
    setStageBody(t, kabir, project.id, "concept", "Concept text.", ctx);
    setStageDone(t, kabir, project.id, "concept", true, ctx);
    setStageSkipped(t, kabir, project.id, "concept", true, ctx);
    expect(chaptersOf(t, project).some((chapter) => chapter.stage === "concept")).toBe(false);
    expect(workbenchProjectView(t, kabir, project.id)?.stages.find((stage) => stage.key === "concept")?.status).toBe("skipped");
    setStageSkipped(t, kabir, project.id, "concept", false, ctx);
    expect(workbenchProjectView(t, kabir, project.id)?.stages.find((stage) => stage.key === "concept")?.status).toBe("done");
    expect(() => setStageSkipped(t, kabir, project.id, "brief", true, ctx)).toThrow(/cannot be skipped/);
    expect(() => setStageSkipped(t, kabir, project.id, "final", true, ctx)).toThrow(/cannot be skipped/);
  });
});

describe("moveStage", () => {
  it("moves between the brief and the final stage, clamped, and refuses at the ends", () => {
    expect(moveStage(t, kabir, project.id, "techpack", 2, ctx)).toBe(2);
    expect(keys().slice(0, 3)).toEqual(["brief", "techpack", "research"]);
    expect(moveStage(t, kabir, project.id, "techpack", 1, ctx)).toBe(2);
    expect(moveStage(t, kabir, project.id, "techpack", 99, ctx)).toBe(keys().length - 1);
    expect(keys().at(-1)).toBe("final");
    expect(() => moveStageBy(t, kabir, project.id, "techpack", "later", ctx)).toThrow("That stage cannot move further.");
    expect(moveStageBy(t, kabir, project.id, "techpack", "earlier", ctx)).toBe(keys().length - 2);
    expect(() => moveStage(t, kabir, project.id, "brief", 3, ctx)).toThrow("The brief stays first and the final stage stays last.");
    expect(positions()).toEqual(keys().map((_, index) => index + 1));
    const view = workbenchProjectView(t, kabir, project.id)!;
    expect(view.stages[0]).toMatchObject({ alwaysOn: true, canMoveEarlier: false, canMoveLater: false, canSkip: false, canDelete: false });
    expect(view.stages[1]).toMatchObject({ canMoveEarlier: false, canMoveLater: true });
  });
});

describe("removeStage", () => {
  it("refuses a template stage, and moves a custom stage's pictures to the references once", () => {
    expect(() => removeStage(t, kabir, project.id, "research", ctx)).toThrow("Only stages you added can be removed. Skip this one instead.");
    const stage = addStage(t, kabir, project.id, { label: "Toile trials" }, ctx);
    const a = addItem(t, kabir, { kind: "image", source: "upload", storage_path: `${kabir.id}/a.jpg` }, ctx);
    const b = addItem(t, kabir, { kind: "image", source: "upload", storage_path: `${kabir.id}/b.jpg` }, ctx);
    linkItem(t, kabir, a.id, project.id, stage.stage, ctx);
    linkItem(t, kabir, b.id, project.id, stage.stage, ctx);
    linkItem(t, kabir, b.id, project.id, null, ctx);
    t.samples.push({ ...structuredClone(t.samples[0]), id: "s-x", owner_id: kabir.id, project_id: project.id, stage: stage.stage });
    expect(removeStage(t, kabir, project.id, stage.stage, ctx)).toEqual({ label: "Toile trials", movedToReferences: 1 });
    const references = t.project_items.filter((link) => link.project_id === project.id && link.stage === null);
    expect(references.map((link) => link.item_id).sort()).toEqual([a.id, b.id].sort());
    expect(t.samples.find((sample) => sample.id === "s-x")?.stage).toBeNull();
    expect(keys()).not.toContain(stage.stage);
    expect(positions()).toEqual(keys().map((_, index) => index + 1));
  });
});

describe("the Still needed list", () => {
  it("writes out the template list first, adds without repeats, and removes only the item named", () => {
    const template = workbenchProjectView(t, kabir, project.id)!.stages.find((stage) => stage.key === "research")!.checklist;
    expect(template.length).toBeGreaterThan(0);
    addChecklistItems(t, kabir, project.id, "research", ["Visit the dye unit", "visit the dye unit", template[0].label], ctx);
    const stage = t.project_stages.find((candidate) => candidate.project_id === project.id && candidate.stage === "research")!;
    expect(stage.checklist.map((item) => item.label)).toEqual([...template.map((item) => item.label), "Visit the dye unit"]);
    setChecklistItem(t, kabir, project.id, "research", stage.checklist.length - 1, true, ctx);
    expect(() => removeChecklistItem(t, kabir, project.id, "research", 0, "Something else", ctx)).toThrow("That list changed. Reload and try again.");
    removeChecklistItem(t, kabir, project.id, "research", stage.checklist.length - 1, "Visit the dye unit", ctx);
    expect(stage.checklist.map((item) => item.label)).toEqual(template.map((item) => item.label));
    expect(() => addChecklistItems(t, kabir, project.id, "research", [" "], ctx)).toThrow("Write what is still needed.");
    expect(() => addChecklistItems(t, kabir, project.id, "research", Array.from({ length: 31 }, (_, i) => `Item ${i}`), ctx)).toThrow("A stage lists 30 things at most.");
    expect(() => removeChecklistItem(t, kabir, project.id, "research", 99, null, ctx)).toThrow("That item is not on the list.");
  });

  it("gives a custom stage no template list, whatever its key", () => {
    const stage = addStage(t, kabir, project.id, { label: "Research" + " two" }, ctx);
    expect(workbenchProjectView(t, kabir, project.id)!.stages.find((candidate) => candidate.key === stage.stage)?.checklist).toEqual([]);
  });
});

describe("appendStageNotes", () => {
  it("appends the Assistant's block after a blank line, records it, marks the action applied, and keeps it out of her own notes", () => {
    setStageBody(t, aditi, "00000000-0000-4000-8000-000000000201", "research", "My own notes.", ctx);
    const action = logAiAction(
      t,
      aditi,
      {
        owner_id: aditi.id,
        project_id: "00000000-0000-4000-8000-000000000201",
        capability: "research_partner",
        stage: "research",
        summary: "Research",
        input_hash: "h",
        output: { ok: true },
        tokens_in: 1,
        tokens_out: 1,
        tokens_reasoning: 0,
        provider: "groq",
        model: "m",
        status: "ok",
        counted: true,
        prompt_version: 1,
        latency_ms: 1,
        created_at: ctx.now,
      },
      ctx,
    );
    const stage = appendStageNotes(t, aditi, "00000000-0000-4000-8000-000000000201", "research", "Kalamkari uses a bamboo pen.", { capability: "research_partner", aiActionId: action.id }, ctx);
    expect(stage.body).toBe("My own notes.\n\nKalamkari uses a bamboo pen.");
    expect(stage.assistant_notes).toEqual([{ text: "Kalamkari uses a bamboo pen.", capability: "research_partner", ai_action_id: action.id, added_at: ctx.now }]);
    expect(t.ai_actions.find((row) => row.id === action.id)?.applied_at).toBe(ctx.now);
    const monsoon = t.projects.find((candidate) => candidate.id === "00000000-0000-4000-8000-000000000201")!;
    const notes = stageNotes({ t, owner: aditi, project: monsoon } as never);
    expect(notes.find((note) => note.ref === "research")?.text).toBe("My own notes.");
    expect(() => appendStageNotes(t, aditi, monsoon.id, "research", "x".repeat(20_001), { capability: "writing", aiActionId: null }, ctx)).toThrow(/longer than/);
    expect(() => appendStageNotes(t, aditi, monsoon.id, "research", "  ", { capability: "writing", aiActionId: null }, ctx)).toThrow("There is nothing to add.");
  });

  it("adds a block with no source as plain notes, with no Assistant label", () => {
    setStageBody(t, aditi, "00000000-0000-4000-8000-000000000201", "research", "My own notes.", ctx);
    const stage = appendStageNotes(t, aditi, "00000000-0000-4000-8000-000000000201", "research", "Range Critic, colour: 4 of 6 looks are red.", null, ctx);
    expect(stage.body).toBe("My own notes.\n\nRange Critic, colour: 4 of 6 looks are red.");
    expect(stage.assistant_notes ?? []).toEqual([]);
  });
});
