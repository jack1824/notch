import { beforeEach, describe, expect, it } from "vitest";
import { studentOf } from "../data/studio";
import { ID } from "../mock";
import type { Profile } from "../types";
import { addItem, EditError, type EditContext } from "./edits";
import { logAiAction } from "./edits-ai";
import {
  cleanResearchFields,
  craftSourcePassages,
  expireResearchRuns,
  liveCraftSources,
  ownResearchRun,
  RESEARCH_RUN_DAYS,
  researchExpiry,
  researchItemInput,
  saveResearchRun,
  savedResearchItem,
  type ResearchItemFields,
} from "./edits-research";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// The research store on a fresh copy of the seed: runs kept 28 days, the curated sources as
// passages, and what an item saved from a resource keeps.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `run-${++ids}` };

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

describe("research runs", () => {
  it("starts a run on the student's project and stage, kept 28 days", () => {
    const run = saveResearchRun(t, aditi, { project_id: ID.project.monsoon, stage: "research", question: "  Ajrakh for a  resort print ", scope: "objects" }, ctx);
    expect(run).toMatchObject({
      id: "run-1",
      owner_id: aditi.id,
      project_id: ID.project.monsoon,
      stage: "research",
      question: "Ajrakh for a resort print",
      scope: "objects",
      status: "running",
      resources: [],
      counted: false,
      created_at: ctx.now,
      expires_at: "2026-10-31T10:00:00.000Z",
    });
    expect(RESEARCH_RUN_DAYS).toBe(28);
    expect(researchExpiry(ctx.now)).toBe(run.expires_at);
  });

  it("writes results on later writes, never moving the question or the project", () => {
    const run = saveResearchRun(t, aditi, { id: "stream-1", question: "Kalamkari", scope: "nonsense" }, ctx);
    expect(run).toMatchObject({ id: "stream-1", scope: "all", project_id: null });
    const action = logAiAction(t, aditi, { ...logRow(), owner_id: aditi.id }, ctx);
    const done = saveResearchRun(
      t,
      aditi,
      { id: "stream-1", question: "Changed", project_id: ID.project.kolam, resources: [{ id: "R1" }], status: "complete", ai_action_id: action.id, counted: true },
      ctx,
    );
    expect(done).toMatchObject({ question: "Kalamkari", project_id: null, resources: [{ id: "R1" }], status: "complete", ai_action_id: action.id, counted: true });
    expect(t.research_runs).toHaveLength(1);
  });

  it("refuses what is not the student's, an empty question and a stage the project lacks", () => {
    expect(() => saveResearchRun(t, aditi, { question: " " }, ctx)).toThrow("Ask a question first.");
    expect(() => saveResearchRun(t, kabir, { question: "Indigo", project_id: ID.project.monsoon }, ctx)).toThrow("That project is not in your Studio.");
    expect(() => saveResearchRun(t, aditi, { question: "Indigo", project_id: ID.project.monsoon, stage: "fit" }, ctx)).toThrow(
      "That stage is not in this project.",
    );
    expect(() => saveResearchRun(t, aditi, { question: "Indigo", stage: "research" }, ctx)).toThrow(/Pick a project/);
    const run = saveResearchRun(t, aditi, { question: "Indigo" }, ctx);
    expect(() => saveResearchRun(t, kabir, { id: run.id, status: "complete" }, ctx)).toThrow("That research is not in your Studio.");
    expect(() => saveResearchRun(t, aditi, { id: run.id, status: "done" as never }, ctx)).toThrow(EditError);
    expect(() => saveResearchRun(t, aditi, { id: run.id, ai_action_id: "someone-else" }, ctx)).toThrow(/Assistant result/);
  });

  it("reads back only the student's own runs that have not expired, and expires old ones", () => {
    const run = saveResearchRun(t, aditi, { question: "Toda embroidery" }, ctx);
    const later = "2026-10-31T10:00:00.000Z";
    expect(ownResearchRun(t, aditi, run.id, "2026-10-30T10:00:00.000Z")).toBe(run);
    expect(() => ownResearchRun(t, kabir, run.id, ctx.now)).toThrow("That research is not in your Studio.");
    expect(() => ownResearchRun(t, aditi, run.id, later)).toThrow("That research has expired. Ask the question again.");
    expect(() => saveResearchRun(t, aditi, { id: run.id, status: "complete" }, { ...ctx, now: later })).toThrow(/expired/);
    saveResearchRun(t, kabir, { question: "Indigo" }, { ...ctx, now: "2026-10-20T10:00:00.000Z" });
    expect(expireResearchRuns(t, later)).toBe(1);
    expect(t.research_runs.map((row) => row.owner_id)).toEqual([kabir.id]);
  });

  it("removes expired runs, anyone's, whenever a new run starts", () => {
    const old = saveResearchRun(t, aditi, { question: "Toda embroidery" }, ctx);
    const kept = saveResearchRun(t, kabir, { question: "Indigo" }, { ...ctx, now: "2026-10-20T10:00:00.000Z" });
    const fresh = saveResearchRun(t, kabir, { question: "Kalamkari" }, { ...ctx, now: "2026-10-31T10:00:00.000Z" });
    expect(t.research_runs.map((row) => row.id)).toEqual([kept.id, fresh.id]);
    expect(t.research_runs.some((row) => row.id === old.id)).toBe(false);
    // A later write of a run still kept removes nothing.
    saveResearchRun(t, kabir, { id: kept.id, status: "complete" }, { ...ctx, now: "2026-10-31T10:00:00.000Z" });
    expect(t.research_runs).toHaveLength(2);
  });
});

function logRow() {
  return {
    owner_id: ID.aditi,
    project_id: null,
    capability: "research_partner" as const,
    stage: null,
    summary: "Answered a question on kalamkari, with 3 sources and 12 resources",
    input_hash: "h",
    output: {},
    tokens_in: 1,
    tokens_out: 1,
    tokens_reasoning: 0,
    provider: "groq" as const,
    model: "m",
    status: "ok" as const,
    counted: true,
    prompt_version: 2,
    latency_ms: 10,
    created_at: ctx.now,
    error: null,
  };
}

describe("craft sources", () => {
  it("sends live quotable rows as passages; held and link-only rows never", () => {
    const passages = craftSourcePassages(t.craft_sources);
    expect(passages).toHaveLength(86);
    expect(passages.some((row) => row.publisher.startsWith("Global InCH"))).toBe(false);
    expect(passages[0]).toEqual({
      id: "gi-15",
      craft: "Kanchipuram silk weaving",
      title: "GI application 15: Kancheepuram Silk",
      url: "https://search.ipindia.gov.in/GIRPublicSearch/Application/Details/15",
      publisher: "Geographical Indications Registry, Intellectual Property India",
      kind: "gi_registry",
      passage: expect.stringContaining("Kancheepuram Silk"),
      page: "Application Details",
      licence: "Public register, Intellectual Property India",
      checked_on: "2026-10-03",
    });
    const held = { ...t.craft_sources[0], id: "held", status: "held" as const };
    expect(craftSourcePassages([held])).toEqual([]);
    expect(liveCraftSources([held, t.craft_sources[0]])).toEqual([t.craft_sources[0]]);
    expect(liveCraftSources(t.craft_sources)).toHaveLength(89);
  });
});

describe("items saved from research", () => {
  const fields: ResearchItemFields = {
    url: "https://collections.vam.ac.uk/item/O132500/",
    title: "Ajrakh, Ismail Mohammad Khatri",
    source_label: "Victoria and Albert Museum",
    credit: "Ismail Mohammad Khatri, ajrakh, Victoria and Albert Museum",
    licence: "© Victoria and Albert Museum, non-commercial",
    source_ref: "vam:O132500",
  };

  it("keeps the resource's page, title, publisher, credit, licence and reference, and none of the student's own fields", () => {
    const item = addItem(t, aditi, researchItemInput(fields, { id: "saved-1", storage_path: `${aditi.id}/saved-1.jpg`, width: 800, height: 1000 }), {
      ...ctx,
      newId: () => "unused",
    });
    expect(item).toMatchObject({
      id: "saved-1",
      kind: "image",
      source: "research",
      url: fields.url,
      title: fields.title,
      source_label: fields.source_label,
      credit: fields.credit,
      licence: fields.licence,
      source_ref: fields.source_ref,
      note: null,
      alt_text: null,
      tags: [],
      palette: [],
      width: 800,
      height: 1000,
    });
    expect(savedResearchItem(t, aditi, "vam:O132500")).toBe(item);
    expect(savedResearchItem(t, kabir, "vam:O132500")).toBeNull();
  });

  it("saves a link when there is no picture", () => {
    expect(researchItemInput(fields, {})).toMatchObject({ kind: "link", storage_path: null, source: "research" });
  });

  it("checks the page and the reference, and cuts text to the item's limits", () => {
    expect(() => cleanResearchFields({ ...fields, url: "javascript:alert(1)" })).toThrow("That resource has no page to save.");
    expect(() => cleanResearchFields({ ...fields, url: "not a url" })).toThrow(EditError);
    expect(() => cleanResearchFields({ ...fields, source_ref: " " })).toThrow(/Search again/);
    expect(() => cleanResearchFields({ ...fields, url: "https://user:secret@collections.vam.ac.uk/item/O1/" })).toThrow(/no page/);
    // The page loses its fragment and share tracking, and keeps what identifies it.
    expect(cleanResearchFields({ ...fields, url: "https://collections.vam.ac.uk/item/O132500/?utm_source=x&fbclid=y&lang=en#image" }).url).toBe(
      "https://collections.vam.ac.uk/item/O132500/?lang=en",
    );
    expect(cleanResearchFields({ ...fields, url: "http://www.calicomuseum.org/" }).url).toBe("http://www.calicomuseum.org/");
    const long = cleanResearchFields({ ...fields, credit: "x".repeat(400), licence: "y".repeat(200), title: "" });
    expect(long.credit).toHaveLength(300);
    expect(long.licence).toHaveLength(120);
    expect(long.title).toBe("collections.vam.ac.uk");
  });
});
