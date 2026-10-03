import { describe, expect, it } from "vitest";
import type { StudioPictureView, WorkbenchStageView } from "@/lib/data/studio";
import type { ProjectFootprint } from "@/lib/store/edits-delete";
import { footprintLines, joinAnd } from "./footprint-lines";
import { applyPictureChange, type ProjectPictures } from "./picture-state";
import { applyStageEdit, neighbourPosition, renumberStages } from "./stage-edits";
import { applyLiveChange, initialLiveStages } from "./stage-state";
import { noteSegments, paragraphsOf } from "./stage-text";
import { cleanHex, colorChoices } from "./project-colors";
import { MAX_PROJECT_TITLE, normalizeProjectTitle, projectTitleProblem } from "./project-title";
import { filterPicker } from "./picker-filter";

function stage(key: string, extra: Partial<WorkbenchStageView> = {}): WorkbenchStageView {
  const alwaysOn = key === "brief" || key === "final";
  return {
    key,
    position: 0,
    number: "00",
    label: key,
    templateLabel: key,
    status: "upcoming",
    statusLabel: "Not started",
    isCustom: false,
    alwaysOn,
    canSkip: !alwaysOn,
    canDelete: false,
    canMoveEarlier: false,
    canMoveLater: false,
    tools: [],
    showsPalette: false,
    techPackStage: false,
    title: null,
    body: null,
    assistantNotes: [],
    hint: "",
    completedAt: null,
    checklist: [],
    pictures: [],
    links: [],
    ...extra,
  };
}

function picture(id: string, kind: StudioPictureView["kind"] = "image"): StudioPictureView {
  return { id, kind, src: null, cutoutSrc: null, color: "#E6E8E1", garment: null, label: id, alt: null, width: 0, height: 0 };
}

const STAGES = renumberStages(["brief", "research", "mood", "sketch", "final"].map((key) => stage(key)));

describe("stage edits", () => {
  it("renumbers and sets the move flags around the brief and the final stage", () => {
    expect(STAGES.map((s) => s.number)).toEqual(["01", "02", "03", "04", "05"]);
    expect(STAGES.map((s) => [s.canMoveEarlier, s.canMoveLater])).toEqual([
      [false, false],
      [false, true],
      [true, true],
      [true, false],
      [false, false],
    ]);
  });

  it("moves a stage between the brief and the final stage, clamped", () => {
    const moved = applyStageEdit(STAGES, { kind: "move", key: "research", toPosition: 4 });
    expect(moved.map((s) => s.key)).toEqual(["brief", "mood", "sketch", "research", "final"]);
    expect(moved.map((s) => s.position)).toEqual([1, 2, 3, 4, 5]);
    const clamped = applyStageEdit(STAGES, { kind: "move", key: "sketch", toPosition: 1 });
    expect(clamped.map((s) => s.key)).toEqual(["brief", "sketch", "research", "mood", "final"]);
    expect(applyStageEdit(STAGES, { kind: "move", key: "brief", toPosition: 3 })).toBe(STAGES);
    expect(applyStageEdit(STAGES, { kind: "move", key: "final", toPosition: 2 })).toBe(STAGES);
  });

  it("renames with the store's cleaning and refuses an empty name", () => {
    expect(applyStageEdit(STAGES, { kind: "rename", key: "mood", label: "  Bagru   visit " })[2].label).toBe("Bagru visit");
    expect(applyStageEdit(STAGES, { kind: "rename", key: "mood", label: "   " })).toBe(STAGES);
  });

  it("skips and brings back, never the brief or the final stage", () => {
    const skipped = applyStageEdit(STAGES, { kind: "skip", key: "mood", skipped: true });
    expect(skipped[2].status).toBe("skipped");
    expect(initialLiveStages(skipped).mood.skipped).toBe(true);
    const back = applyStageEdit(skipped, { kind: "skip", key: "mood", skipped: false });
    expect(back[2].status).toBe("upcoming");
    expect(applyStageEdit(STAGES, { kind: "skip", key: "final", skipped: true })).toBe(STAGES);
  });

  it("knows where one move lands", () => {
    expect(neighbourPosition(STAGES[2], "earlier")).toBe(2);
    expect(neighbourPosition(STAGES[1], "earlier")).toBeNull();
    expect(neighbourPosition(STAGES[3], "later")).toBeNull();
  });
});

describe("checklist live changes", () => {
  const live = initialLiveStages([stage("mood", { checklist: [{ label: "Palette", done: false }] })]);

  it("adds cleaned items once, case aside", () => {
    const next = applyLiveChange(live, { stage: "mood", kind: "add-items", labels: ["  Swatch   cards ", "palette", "Swatch cards"] });
    expect(next.mood.checklist.map((item) => item.label)).toEqual(["Palette", "Swatch cards"]);
    expect(applyLiveChange(live, { stage: "mood", kind: "add-items", labels: [" "] })).toBe(live);
  });

  it("removes an item only while it is still where it was", () => {
    expect(applyLiveChange(live, { stage: "mood", kind: "remove-item", index: 0, label: "Palette" }).mood.checklist).toEqual([]);
    expect(applyLiveChange(live, { stage: "mood", kind: "remove-item", index: 0, label: "Other" })).toBe(live);
  });
});

describe("picture changes", () => {
  const state: ProjectPictures = {
    stages: [stage("final", { pictures: [picture("a"), picture("b"), picture("c")], links: [picture("l", "link")] })],
    references: [picture("r1")],
  };

  it("adds pictures to a stage once, and only images", () => {
    const next = applyPictureChange(state, { kind: "add", stage: "final", pictures: [picture("b"), picture("d"), picture("n", "note")] });
    expect(next.stages[0].pictures.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("adds anything to the references once", () => {
    const next = applyPictureChange(state, { kind: "add", stage: null, pictures: [picture("r1"), picture("n", "note")] });
    expect(next.references.map((p) => p.id)).toEqual(["r1", "n"]);
  });

  it("removes from a stage, links included, and from the references", () => {
    expect(applyPictureChange(state, { kind: "remove", stage: "final", itemId: "b" }).stages[0].pictures.map((p) => p.id)).toEqual(["a", "c"]);
    expect(applyPictureChange(state, { kind: "remove", stage: "final", itemId: "l" }).stages[0].links).toEqual([]);
    expect(applyPictureChange(state, { kind: "remove", stage: null, itemId: "r1" }).references).toEqual([]);
  });

  it("moves a picture, and to 0 makes it the cover", () => {
    expect(applyPictureChange(state, { kind: "move", stage: "final", itemId: "c", toIndex: 0 }).stages[0].pictures.map((p) => p.id)).toEqual(["c", "a", "b"]);
    expect(applyPictureChange(state, { kind: "move", stage: "final", itemId: "a", toIndex: 99 }).stages[0].pictures.map((p) => p.id)).toEqual(["b", "c", "a"]);
  });
});

describe("stage text", () => {
  it("marks the Assistant's blocks while they are unchanged", () => {
    const body = "My notes.\n\nA question from the Assistant.\n\nMore of mine.";
    expect(noteSegments(body, ["A question from the Assistant."])).toEqual([
      { text: "My notes.", assistant: false },
      { text: "A question from the Assistant.", assistant: true },
      { text: "More of mine.", assistant: false },
    ]);
    expect(noteSegments("Edited now.", ["A question from the Assistant."])).toEqual([{ text: "Edited now.", assistant: false }]);
  });

  it("finds two identical blocks in two places", () => {
    expect(noteSegments("X\n\nX", ["X", "X"]).map((s) => s.assistant)).toEqual([true, true]);
  });

  it("splits paragraphs on blank lines", () => {
    expect(paragraphsOf("One\nline\n\n  \n\nTwo")).toEqual(["One\nline", "Two"]);
  });
});

describe("project colors", () => {
  it("cleans hex values", () => {
    expect(cleanHex("8e3328")).toBe("#8E3328");
    expect(cleanHex("#8E332")).toBeNull();
  });

  it("offers the palette first, each hex once, and keeps the current color", () => {
    const choices = colorChoices([{ name: "Rust", hex: "#8e3328" }, { name: "Sky", hex: "#A0C4E8" }], "#123456");
    expect(choices[0]).toEqual({ name: "Current color", hex: "#123456" });
    expect(choices[1]).toEqual({ name: "Rust", hex: "#8E3328" });
    expect(choices.filter((c) => c.hex === "#8E3328")).toHaveLength(1);
  });
});

describe("project title", () => {
  it("collapses spaces and refuses an empty or over-long name with a sentence", () => {
    expect(normalizeProjectTitle("  Kolam   knitted ")).toBe("Kolam knitted");
    expect(projectTitleProblem("")).toBe("Give the project a name.");
    expect(projectTitleProblem("A".repeat(MAX_PROJECT_TITLE))).toBeNull();
    expect(projectTitleProblem("A".repeat(MAX_PROJECT_TITLE + 1))).toBe("Shorten the name to 120 characters or fewer.");
  });
});

describe("footprint lines", () => {
  const empty: ProjectFootprint = {
    stages: 7,
    pictures: 0,
    techPack: false,
    madeFrom: 0,
    tools: { repeats: 0, colorways: 0, weaveDrafts: 0, craftDocs: 0, rangePlan: false, materials: 0, fittings: 0 },
    kept: { samples: 0, printExports: 0 },
    published: false,
  };

  it("lists only what applies", () => {
    expect(footprintLines(empty, "/a/b")).toEqual(["Its 7 stages, with their text and checklists."]);
  });

  it("names the tools' work and what stays", () => {
    const lines = footprintLines(
      {
        ...empty,
        pictures: 3,
        techPack: true,
        madeFrom: 1,
        tools: { repeats: 1, colorways: 2, weaveDrafts: 0, craftDocs: 1, rangePlan: true, materials: 4, fittings: 0 },
        kept: { samples: 2, printExports: 1 },
        published: true,
      },
      "/student/project",
    );
    expect(lines).toContain("Its work in the tools: 1 repeat, 2 colorways, 1 craft study, the range plan and 4 materials.");
    expect(lines).toContain("2 samples and 1 print export stay in their tools, without this project.");
    expect(lines).toContain("Its portfolio page at /student/project goes offline.");
    expect(lines).toContain("1 motion ad and its video.");
    expect(joinAnd(["a"])).toBe("a");
  });
});

describe("picker filter", () => {
  const item = (id: string, search: string) => ({
    id,
    kind: "image" as const,
    src: null,
    color: "#E6E8E1",
    label: id,
    alt: null,
    note: null,
    search,
    inReferences: false,
    stages: [],
    createdAt: "2026-10-01T00:00:00Z",
  });
  const items = [item("a", "laterite wall rust"), item("b", "indigo stripes"), item("c", "rust kantha")];

  it("matches every word and leaves out what the project holds", () => {
    expect(filterPicker(items, "Rust", "all", new Set()).map((i) => i.id)).toEqual(["a", "c"]);
    expect(filterPicker(items, "rust wall", "all", new Set()).map((i) => i.id)).toEqual(["a"]);
    expect(filterPicker(items, "", "outside", new Set(["a", "b"])).map((i) => i.id)).toEqual(["c"]);
  });
});
