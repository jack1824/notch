import { describe, expect, it } from "vitest";
import type { AiActionInput } from "../store/edits-ai";
import { ID } from "../mock";
import { logAiAction, markAiApplied } from "../store/edits-ai";
import { buildSeed } from "../store/seed";
import { aiCapabilityLabel, aiLogView, publicAiLog } from "./ai-log";
import { studentOf } from "./studio";

// The AI log tab and "How AI was used", read from rows logged on the seed.

const KABIR = "00000000-0000-4000-8000-000000000102";

function seeded() {
  const t = buildSeed();
  const aditi = studentOf(t, "aditirao");
  let n = 0;
  const ctx = { now: "2026-10-03T10:00:00.000Z", newId: () => `log-${++n}` };
  const log = (fields: Partial<AiActionInput>): AiActionInput => ({
    owner_id: ID.aditi,
    project_id: ID.project.monsoon,
    capability: "writing",
    stage: "mood",
    summary: "Mood board text, 2 drafts",
    input_hash: "h",
    output: { secret: "draft text" },
    tokens_in: 900,
    tokens_out: 200,
    tokens_reasoning: 0,
    provider: "groq",
    model: "m",
    status: "ok",
    counted: true,
    prompt_version: 1,
    latency_ms: 1000,
    created_at: "2026-10-02T09:00:00.000Z",
    error: null,
    ...fields,
  });
  // Each action is logged when it ran (a row is dated by the store's clock, at most 15 minutes back).
  const at = (fields: Partial<AiActionInput>) => {
    const row = log(fields);
    return logAiAction(t, aditi, row, { ...ctx, now: row.created_at });
  };
  const brief = at({ capability: "brief_decoder", stage: "brief", summary: "Brief decoded", created_at: "2026-06-04T20:00:00.000Z" });
  markAiApplied(t, aditi, brief.id, ctx);
  at({});
  at({ capability: "chore", stage: null, summary: "Palette suggestions", created_at: "2026-10-02T19:00:00.000Z" });
  at({ status: "failed", summary: "Should not show" });
  return { t, aditi };
}

describe("aiLogView", () => {
  it("lists the project's finished actions, newest first, with stage names and Kolkata dates", () => {
    const { t, aditi } = seeded();
    const view = aiLogView(t, aditi, ID.project.monsoon);
    expect(view?.showOnPortfolio).toBe(true);
    expect(view?.rows.map((row) => [row.date, row.capabilityLabel, row.summary, row.stageLabel, row.applied])).toEqual([
      // 19:00 UTC is 00:30 the next day in Kolkata.
      ["2026-10-03", "Suggestions", "Palette suggestions", null, false],
      ["2026-10-02", "Writing help", "Mood board text, 2 drafts", "Mood and color", false],
      ["2026-06-05", "Brief decoder", "Brief decoded", "Brief", true],
    ]);
  });

  it("is the owner's only", () => {
    const { t } = seeded();
    expect(aiLogView(t, studentOf(t, "kabirmenon"), ID.project.monsoon)).toBeNull();
  });
});

describe("publicAiLog", () => {
  it("groups summaries by stage in the project's order, with nothing private", () => {
    const { t } = seeded();
    const monsoon = t.projects.find((project) => project.id === ID.project.monsoon)!;
    const log = publicAiLog(t, monsoon);
    expect(log).toEqual([
      { stageLabel: "Brief", entries: [{ capabilityLabel: "Brief decoder", summary: "Brief decoded", date: "2026-06-05" }] },
      { stageLabel: "Mood and color", entries: [{ capabilityLabel: "Writing help", summary: "Mood board text, 2 drafts", date: "2026-10-02" }] },
      { stageLabel: null, entries: [{ capabilityLabel: "Suggestions", summary: "Palette suggestions", date: "2026-10-03" }] },
    ]);
    expect(JSON.stringify(log)).not.toMatch(/secret|draft text|Should not show|log-/);
  });

  it("is hidden when the project is not published, the log is off, or nothing was logged", () => {
    const { t } = seeded();
    const monsoon = t.projects.find((project) => project.id === ID.project.monsoon)!;
    expect(publicAiLog(t, { ...monsoon, show_ai_log: false })).toBeNull();
    expect(publicAiLog(t, { ...monsoon, published_at: null })).toBeNull();
    const indigo = t.projects.find((project) => project.owner_id === KABIR)!;
    expect(publicAiLog(t, indigo)).toBeNull();
  });

  it("labels every capability in sentence case", () => {
    for (const id of ["brief_decoder", "research_partner", "provocations", "range_critic", "technical_checker", "writing", "mock_jury", "chore"] as const) {
      expect(aiCapabilityLabel(id)).toMatch(/^[A-Z][a-z ]+$/);
    }
  });
});
