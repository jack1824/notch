import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import { createWeaveDraft } from "../store/edits-toolkit";
import { presetDraft } from "../weave";
import { studentOf } from "./studio";
import { weaveDraftSummary, weaveStudioHref, weaveStudioView } from "./weave";

// The Weave Draft Studio's view on the seed: which project and draft open, the saved drafts
// list, and the context line over the title (WeaveStudio.dc.html:29).

const KORA = "00000000-0000-4000-8000-000000000205";
const ctx = { now: "2026-10-03T10:00:00.000Z", newId: () => "00000000-0000-4000-8000-00000000f001" };

describe("weaveStudioView", () => {
  it("opens Aditi's most recent draft on its project, as the mockup shows it", () => {
    const t = buildSeed();
    const view = weaveStudioView(t, studentOf(t, "aditirao"));
    expect(view?.project.id).toBe(KORA);
    expect(view?.contextLine).toBe("Kora cotton, woven  |  Stage 5, Repeats, colorways and weaves");
    expect(view?.draft).toMatchObject({
      id: ID.toolkit.koraTwill,
      name: "Kora 2/2 twill, madder stripe",
      shafts: 4,
      treadles: 4,
      epi: 40,
      ppi: 36,
    });
    expect(view?.draft?.threading).toHaveLength(24);
    expect(view?.drafts).toEqual([
      {
        id: ID.toolkit.koraTwill,
        name: "Kora 2/2 twill, madder stripe",
        href: weaveStudioHref(KORA, ID.toolkit.koraTwill),
        meta: ["24 x 24", "4 shafts, 4 treadles"],
        weave: "2/2 twill",
      },
    ]);
    expect(view?.projects.map((project) => project.title)).toEqual([
      "Monsoon, reworked in khadi",
      "Kolam, knitted",
      "Kora cotton, woven",
    ]);
    expect(view?.author).toBe("Aditi Rao");
    expect(view?.openKey).toBe("");
    expect(view?.basePath).toBe("/studio/tools/weave-studio");
    expect(view?.newDraftHref).toBe(`/studio/tools/weave-studio?project=${KORA}&draft=new`);
  });

  it("opens the project asked for, with no draft when it has none", () => {
    const t = buildSeed();
    const view = weaveStudioView(t, studentOf(t, "aditirao"), { projectId: ID.project.monsoon });
    expect(view?.project.id).toBe(ID.project.monsoon);
    expect(view?.drafts).toEqual([]);
    expect(view?.draft).toBeNull();
  });

  it("opens a new draft for ?draft=new and remembers what was asked", () => {
    const t = buildSeed();
    const view = weaveStudioView(t, studentOf(t, "aditirao"), { projectId: KORA, draftId: "new" });
    expect(view?.draft).toBeNull();
    expect(view?.drafts).toHaveLength(1);
    expect(view?.openKey).toBe("new");
  });

  it("follows a draft to its project, and never opens another student's draft", () => {
    const t = buildSeed();
    expect(weaveStudioView(t, studentOf(t, "aditirao"), { draftId: ID.toolkit.koraTwill })?.project.id).toBe(KORA);
    const kabir = weaveStudioView(t, studentOf(t, "kabirmenon"), { draftId: ID.toolkit.koraTwill });
    expect(kabir?.draft).toBeNull();
    expect(kabir?.drafts).toEqual([]);
    // A fashion project offers no weave stage: the line is the project's title alone.
    expect(kabir?.contextLine).toBe(kabir?.project.title);
  });

  it("lists a project's drafts newest first and marks one the student changed", () => {
    const t = buildSeed();
    const aditi = studentOf(t, "aditirao");
    const changed = {
      ...presetDraft("plain"),
      threading: presetDraft("plain").threading.map((s, i) => (i === 0 ? null : s)),
    };
    createWeaveDraft(t, aditi, { ...changed, project_id: KORA, name: "Test plain, one end loose" }, ctx);
    const view = weaveStudioView(t, aditi, { projectId: KORA });
    expect(view?.drafts.map((draft) => draft.name)).toEqual([
      "Test plain, one end loose",
      "Kora 2/2 twill, madder stripe",
    ]);
    expect(view?.drafts[0].weave).toBeNull();
    expect(view?.draft?.name).toBe("Test plain, one end loose");
  });

  it("reads a malformed stored row through the engine", () => {
    const t = buildSeed();
    const row = t.weave_drafts[0];
    Object.assign(row, { shafts: 40, epi: -3 });
    expect(weaveDraftSummary(row).meta).toEqual(["24 x 24", "8 shafts, 4 treadles"]);
    expect(weaveStudioView(t, studentOf(t, "aditirao"))?.draft).toMatchObject({ shafts: 8, epi: 1 });
  });

  it("is null for a student without an active project", () => {
    const t = buildSeed();
    const aditi = studentOf(t, "aditirao");
    for (const project of t.projects) if (project.owner_id === aditi.id) project.status = "archived";
    expect(weaveStudioView(t, aditi)).toBeNull();
  });
});
