import { describe, expect, it } from "vitest";
import type { ResearchRun } from "../types";
import { snapshotOf } from "./runs";

const run: ResearchRun = {
  id: "run-1",
  owner_id: "owner",
  project_id: "p1",
  stage: "research",
  question: "ajrakh",
  scope: "images",
  plan: { restated: "Ajrakh", topic: "ajrakh", mustTerms: ["ajrakh"], expandTerms: ["indigo"], clarify: null, by: "model" },
  resources: [{ id: "R1", ref: "met:1" }, "junk"],
  passages: [],
  answer: { written: null, places: [], yours: [], skipped: "daily_answers_used", notice: "Resources only today.", summary: "Found 1 resource on ajrakh" },
  status: "resources_only",
  sources_status: [{ source: "met", label: "The Met", status: "ok", count: 1, ms: 10 }],
  ai_action_id: null,
  counted: false,
  created_at: "2026-10-03T00:00:00Z",
  expires_at: "2026-10-31T00:00:00Z",
};

describe("snapshotOf", () => {
  it("gives the stored run back for the reconnect path", () => {
    const snapshot = snapshotOf(run, "Research and craft study");
    expect(snapshot).toMatchObject({ runId: "run-1", scope: "images", status: "resources_only", stageLabel: "Research and craft study", counted: false });
    expect(snapshot.resources).toHaveLength(1);
    expect(snapshot.outcome?.notice).toBe("Resources only today.");
    expect(snapshot.plan?.mustTerms).toEqual(["ajrakh"]);
  });

  it("reads a row older code wrote as empty parts, not an error", () => {
    const snapshot = snapshotOf({ ...run, plan: null, answer: "old", resources: [], sources_status: null, scope: "weird" });
    expect(snapshot).toMatchObject({ plan: null, outcome: null, resources: [], sources: [], scope: "all" });
  });
});
