import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Resource, StoredOutcome } from "@/lib/research/types";

// The research panel's saves on a store in a temporary folder, as the default student (Aditi).
// A save reads the resource from the student's own run, never from what the browser sends; the
// network is replaced.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/link-preview", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/link-preview")>()),
  previewLink: vi.fn(async () => ({ pageUrl: "https://example.org/x", source: "web", sourceLabel: "example.org", title: null, imageAlt: null, image: null, problem: "no_image" })),
  safeGet: vi.fn(),
}));

let dir: string;
let actions: typeof import("./actions");
let db: typeof import("@/lib/store/db");
let edits: typeof import("@/lib/store/edits");
let research: typeof import("@/lib/store/edits-research");

const PAPER: Resource = {
  id: "R1",
  score: 4,
  ref: "doi:10.9999/test.ajrakh.1",
  source: "crossref",
  sourceName: "Test Textile History, via Crossref",
  kind: "paper",
  tier: "scholarly",
  access: "library",
  title: "Test study of ajrakh printing",
  makers: [{ name: "Test Author", role: "author" }],
  date: "2016",
  dateRange: { from: 2016, to: 2016 },
  place: null,
  techniques: [],
  materials: [],
  creditLine: "Author, T. (2016). Test study of ajrakh printing. Test Textile History.",
  licence: { code: "unknown", label: "Paper, check access through your library", url: null, imageUse: "view_only" },
  designNote: null,
  image: null,
  pageUrl: "https://doi.org/10.9999/test.ajrakh.1",
  snippet: null,
  extra: { type: "paper", authors: ["Test Author"], year: 2016, venue: "Test Textile History", doi: "10.9999/test.ajrakh.1", workType: "Journal article", cite: { apa: "Author, T. (2016). Test APA.", harvard: "Author, T. (2016) Test Harvard." } },
  readable: false,
  retrievedAt: "2026-10-03T00:00:00Z",
  cacheUntil: "2026-10-10T00:00:00Z",
};

const OUTCOME: StoredOutcome = {
  written: {
    claims: [{ about: "a", text: "Test claim.", sourceId: "S1", quote: "a test quote of five words" }],
    sources: [{ id: "S1", ids: ["S1"], title: "Test source", url: "https://example.org/notch-fixtures/s", publisher: "Test publisher", kindLabel: "Article", licence: "CC BY-SA 4.0", page: null, checkedOn: "2026-10-03", quotes: ["a test quote of five words"], resourceId: null, differs: null, applicantStatement: false }],
    notFound: [{ question: "how long it takes", who: "artisans" }],
    groups: [],
    lookCloser: [],
    nextQuestions: [],
    fromYours: [],
    aiActionId: null,
  },
  places: [],
  yours: [],
  skipped: null,
  notice: null,
  summary: "Answered",
};

let runId: string;
let projectId: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-research-actions-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  edits = await import("@/lib/store/edits");
  research = await import("@/lib/store/edits-research");
  actions = await import("./actions");
  const t = await db.readTables();
  const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
  projectId = t.projects.find((project) => project.owner_id === owner.id && t.project_stages.some((stage) => stage.project_id === project.id && stage.stage === "research"))!.id;
  const run = await db.writeTables((tables) =>
    research.saveResearchRun(tables, owner, { question: "Test ajrakh question", project_id: projectId, stage: "research", resources: [PAPER], answer: OUTCOME, status: "complete" }, edits.editContext()),
  );
  runId = run.id;
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("saveResearchResource", () => {
  it("saves a paper as a link with its citation as the credit, to the stage, from the run's own record", async () => {
    const result = await actions.saveResearchResource({ runId, resourceId: "R1", projectId, stage: "research" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.alreadySaved).toBe(false);
    const t = await db.readTables();
    const item = t.items.find((candidate) => candidate.id === result.value.item.id)!;
    expect(item).toMatchObject({
      kind: "link",
      source: "research",
      url: "https://doi.org/10.9999/test.ajrakh.1",
      credit: "Author, T. (2016). Test APA.",
      licence: "Paper, check access through your library",
      source_ref: "doi:10.9999/test.ajrakh.1",
      note: null,
      alt_text: null,
      tags: [],
    });
    expect(t.project_items.some((link) => link.item_id === item.id && link.project_id === projectId && link.stage === "research")).toBe(true);
  });

  it("answers a second tap with the same item", async () => {
    const again = await actions.saveResearchResource({ runId, resourceId: "R1", projectId, stage: "research" });
    expect(again.ok && again.value.alreadySaved).toBe(true);
  });

  it("refuses a resource or run that is not the student's, and invalid input", async () => {
    expect(await actions.saveResearchResource({ runId, resourceId: "R9" })).toEqual({ ok: false, error: "That resource is not in this research. Search again." });
    expect(await actions.saveResearchResource({ runId: "someone-elses", resourceId: "R1" })).toEqual({ ok: false, error: "That research is not in your Studio." });
    expect(await actions.saveResearchResource({ runId, resourceId: "R99" as never })).toEqual({ ok: false, error: "Something in that change was not valid." });
  });
});

describe("savedResearchResources", () => {
  it("names the run's resources already in the Swatchbook, so the cards say so after a reload", async () => {
    const saved = await actions.savedResearchResources(runId);
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const t = await db.readTables();
    const item = t.items.find((candidate) => candidate.source === "research" && candidate.source_ref === PAPER.ref)!;
    expect(saved.value).toEqual([{ resourceId: "R1", itemId: item.id }]);
    expect(await actions.savedResearchResources("someone-elses")).toEqual({ ok: false, error: "That research is not in your Studio." });
  });
});

describe("researchStarters", () => {
  it("offers two questions to start from, for her project or none", async () => {
    const forProject = await actions.researchStarters(projectId);
    expect(forProject.ok && forProject.value).toHaveLength(2);
    const none = await actions.researchStarters(null);
    expect(none.ok && none.value).toHaveLength(2);
  });
});

describe("researchSaveTargets", () => {
  it("lists the student's active projects for \"Save somewhere else\"", async () => {
    const result = await actions.researchSaveTargets();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.length).toBeGreaterThan(0);
    const t = await db.readTables();
    const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
    for (const target of result.value) expect(t.projects.find((project) => project.id === target.id)?.owner_id).toBe(owner.id);
  });

  it("saves an already saved resource to another project as well, without a stage", async () => {
    const targets = await actions.researchSaveTargets();
    const other = targets.ok ? targets.value.find((target) => target.id !== projectId) : undefined;
    if (!other) return;
    const result = await actions.saveResearchResource({ runId, resourceId: "R1", projectId: other.id, stage: null });
    expect(result.ok && result.value.alreadySaved).toBe(true);
    if (!result.ok) return;
    const t = await db.readTables();
    expect(t.project_items.some((link) => link.item_id === result.value.item.id && link.project_id === other.id)).toBe(true);
  });
});

describe("addResearchToStage", () => {
  it("adds the claims, quotes, gaps and sources to the stage's notes", async () => {
    const result = await actions.addResearchToStage({ runId, projectId, stage: "research" });
    expect(result).toEqual({ ok: true, value: null });
    const body = (await db.readTables()).project_stages.find((stage) => stage.project_id === projectId && stage.stage === "research")!.body!;
    expect(body).toContain("Research (Assistant): Test ajrakh question");
    expect(body).toContain('- Test claim. [1] "a test quote of five words"');
    expect(body).toContain("1. Test source, Test publisher, CC BY-SA 4.0. https://example.org/notch-fixtures/s");
  });
});
