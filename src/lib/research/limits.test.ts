import { describe, expect, it } from "vitest";
import { buildSeed } from "../store/seed";
import type { AiAction, ResearchRun } from "../types";
import { answerSkip, answersToday, researchLimits, runRefusal, runsLastHour, skipNotice } from "./limits";

const NOW = Date.parse("2026-10-03T12:00:00+05:30");
const ON = { AI_ENABLED: "true", GROQ_API_KEY: "gsk_test", AI_MODEL_TEXT: "groq:test-model", NODE_ENV: "test" };

function run(owner: string, at: number, counted = false): ResearchRun {
  return {
    id: `run-${at}-${counted}`,
    owner_id: owner,
    project_id: null,
    stage: null,
    question: "q",
    scope: "all",
    plan: null,
    resources: [],
    passages: [],
    answer: null,
    status: "complete",
    sources_status: null,
    ai_action_id: null,
    counted,
    created_at: new Date(at).toISOString(),
    expires_at: new Date(at + 28 * 86_400_000).toISOString(),
  };
}

describe("research limits", () => {
  it("read their env, with defaults", () => {
    expect(researchLimits({})).toEqual({ runsPerHour: 20, answersPerDay: 8 });
    expect(researchLimits({ RESEARCH_RUNS_PER_HOUR: "5", RESEARCH_ANSWERS_PER_DAY: "x" })).toEqual({ runsPerHour: 5, answersPerDay: 8 });
  });

  it("refuse a 21st run in an hour", () => {
    const t = buildSeed();
    const owner = t.profiles[0].id;
    t.research_runs = Array.from({ length: 20 }, (_, i) => run(owner, NOW - i * 60_000));
    expect(runsLastHour(t, owner, NOW)).toBe(20);
    expect(runRefusal(t, owner, NOW, {})).toBe("That is 20 searches in the last hour. Wait a little, then ask again.");
    expect(runRefusal(t, owner, NOW + 3_600_001, {})).toBeNull();
  });

  it("finish as resources only when the Assistant is off, the month is used, or the day's 8 answers are", () => {
    const t = buildSeed();
    const owner = t.profiles[0].id;
    expect(answerSkip(t, owner, NOW, { ...ON, AI_ENABLED: "false" })).toBe("off");
    expect(answerSkip(t, owner, NOW, ON)).toBeNull();
    t.research_runs = Array.from({ length: 8 }, (_, i) => run(owner, NOW - i * 60_000, true));
    expect(answersToday(t, owner, NOW)).toBe(8);
    expect(answerSkip(t, owner, NOW, ON)).toBe("daily_answers_used");
    expect(skipNotice("daily_answers_used", t, owner, NOW, ON)).toBe("Resources only today. Written answers are back tomorrow.");
    t.research_runs = [];
    const row = (i: number): AiAction => ({
      id: `a${i}`,
      owner_id: owner,
      project_id: null,
      capability: "writing",
      stage: null,
      summary: "x",
      input_hash: "",
      output: null,
      tokens_in: 0,
      tokens_in_raw: null,
      tokens_out: 0,
      tokens_reasoning: 0,
      provider: null,
      model: null,
      status: "ok",
      counted: true,
      prompt_version: 1,
      latency_ms: 0,
      applied_at: null,
      created_at: new Date(NOW - i * 1000).toISOString(),
    });
    t.ai_actions = Array.from({ length: 3 }, (_, i) => row(i));
    expect(answerSkip(t, owner, NOW, { ...ON, AI_MONTHLY_FREE_ACTIONS: "3" })).toBe("allowance_used");
    expect(skipNotice("allowance_used", t, owner, NOW, { ...ON, AI_MONTHLY_FREE_ACTIONS: "3" })).toBe("Resources only. Written answers reset on 1 November.");
  });
});
