import { describe, expect, it } from "vitest";
import {
  aiStatus,
  checkAiConfig,
  DEFAULT_LIMITS,
  isProductionEnv,
  parseModelRoute,
  readAiConfig,
  routeFor,
  visionAvailable,
  type Env,
} from "./config";
import { AiError } from "./types";

// Fixture model ids (env examples only; the code never names one).
const ENV: Env = {
  AI_ENABLED: "true",
  GROQ_API_KEY: "gsk_test",
  GEMINI_API_KEY: "gm_test",
  AI_MODEL_TEXT: "groq:openai/gpt-oss-120b",
  AI_MODEL_FAST: "groq:openai/gpt-oss-20b",
  AI_MODEL_VISION: "gemini:gemini-3.5-flash-lite",
  AI_MODEL_VISION_STRONG: "gemini:gemini-3.8-flash",
  AI_MODEL_FALLBACK_TEXT: "gemini:gemini-3.5-flash-lite",
};

const TEXT = { provider: "groq", model: "openai/gpt-oss-120b" };
const FAST = { provider: "groq", model: "openai/gpt-oss-20b" };
const LITE = { provider: "gemini", model: "gemini-3.5-flash-lite" };
const STRONG = { provider: "gemini", model: "gemini-3.8-flash" };

const route = (env: Env, ...args: Parameters<typeof routeFor> extends [unknown, ...infer R] ? R : never) =>
  routeFor(readAiConfig(env), ...args);

function offReason(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).kind).toBe("off");
    return (error as AiError).message;
  }
  throw new Error("expected AiError off");
}

describe("parseModelRoute", () => {
  it("splits at the first colon, so Groq's slashes and later colons stay in the model id", () => {
    expect(parseModelRoute("groq:openai/gpt-oss-120b")).toEqual(TEXT);
    expect(parseModelRoute("nvidia:vendor/model:v2:latest")).toEqual({ provider: "nvidia", model: "vendor/model:v2:latest" });
    expect(parseModelRoute("  Gemini:gemini-3.8-flash  ")).toEqual(STRONG);
  });

  it("says exactly what is wrong", () => {
    expect(() => parseModelRoute("openai/gpt-oss-120b", "AI_MODEL_TEXT")).toThrow(/AI_MODEL_TEXT must be written provider:model/);
    expect(() => parseModelRoute("groq:", "AI_MODEL_TEXT")).toThrow(/provider:model/);
    expect(() => parseModelRoute(":x", "AI_MODEL_TEXT")).toThrow(/provider:model/);
    expect(() => parseModelRoute("openai:gpt-5", "AI_MODEL_TEXT")).toThrow('AI_MODEL_TEXT names "openai"; use one of groq, gemini, nvidia.');
    expect(() => parseModelRoute("groq:two words", "AI_MODEL_TEXT")).toThrow(/malformed model id/);
  });

  it("never repeats the value, in case a key was pasted into the wrong variable", () => {
    for (const value of ["gsk_SECRETKEYVALUE123", "AIzaSECRETKEYVALUE:123", "gsk_SECRETKEYVALUE123x:model"]) {
      try {
        parseModelRoute(value, "AI_MODEL_TEXT");
        throw new Error("expected a throw");
      } catch (error) {
        expect((error as Error).message).not.toContain("SECRET");
      }
    }
    const config = readAiConfig({ ...ENV, AI_MODEL_TEXT: "gsk_SECRETKEYVALUE123" });
    expect(JSON.stringify(config.problems)).not.toContain("SECRET");
  });
});

describe("readAiConfig", () => {
  it("reads keys, models and the default limits", () => {
    const config = readAiConfig(ENV);
    expect(config.enabled).toBe(true);
    expect(config.limits).toEqual({ monthlyFreeActions: 100, ratePerMinute: 6, cacheDays: 7, timeoutMs: 45_000, maxImagesPerCall: 50 });
    expect(config.limits).toEqual(DEFAULT_LIMITS);
    expect(config.keys).toEqual({ groq: "gsk_test", gemini: "gm_test", nvidia: null });
    expect(config.models.get("AI_MODEL_TEXT")).toEqual(TEXT);
    expect(config.problems).toEqual([]);
    expect(aiStatus(config)).toEqual({ on: true });
  });

  it("reads limits from env", () => {
    const config = readAiConfig({
      ...ENV,
      AI_MONTHLY_FREE_ACTIONS: "62",
      AI_RATE_PER_MINUTE: "3",
      AI_CACHE_DAYS: "0",
      AI_TIMEOUT_MS: "30000",
      AI_MAX_IMAGES_PER_CALL: "6",
    });
    expect(config.limits).toEqual({ monthlyFreeActions: 62, ratePerMinute: 3, cacheDays: 0, timeoutMs: 30_000, maxImagesPerCall: 6 });
  });

  it("turns the assistant off for a malformed limit, naming the variable", () => {
    for (const [name, value] of [["AI_RATE_PER_MINUTE", "six"], ["AI_CACHE_DAYS", "-1"], ["AI_TIMEOUT_MS", "4.5"], ["AI_MONTHLY_FREE_ACTIONS", "1e3"]]) {
      const config = readAiConfig({ ...ENV, [name]: value });
      expect(config.problems).toHaveLength(1);
      expect(config.problems[0]).toMatchObject({ variable: name, severity: "off" });
      expect(config.problems[0].message).toContain(`${name} must be a whole number`);
      expect(aiStatus(config)).toMatchObject({ on: false });
    }
  });

  it("is off unless AI_ENABLED says true, and flags a value it cannot read", () => {
    for (const value of ["true", "TRUE", "1", "yes", "on"]) expect(readAiConfig({ ...ENV, AI_ENABLED: value }).enabled).toBe(true);
    for (const value of [undefined, "", "false", "0", "off"]) {
      const config = readAiConfig({ ...ENV, AI_ENABLED: value });
      expect(config.enabled).toBe(false);
      expect(config.problems).toEqual([]);
      expect(aiStatus(config)).toEqual({ on: false, reason: "The assistant is off: AI_ENABLED is not true." });
    }
    const typo = readAiConfig({ ...ENV, AI_ENABLED: "ture" });
    expect(typo.problems[0]).toMatchObject({ variable: "AI_ENABLED", severity: "off" });
    expect(aiStatus(typo)).toEqual({ on: false, reason: 'AI_ENABLED must be "true" or "false".' });
  });

  it("never repeats the value of AI_ENABLED or a limit, in case a key was pasted there", () => {
    const problems = checkAiConfig({ ...ENV, AI_ENABLED: "gsk_ABCDEFGHIJKLMNOP", AI_TIMEOUT_MS: "gsk_QRSTUVWXYZ", AI_CACHE_DAYS: "999999" });
    expect(problems.map((p) => p.variable).sort()).toEqual(["AI_CACHE_DAYS", "AI_ENABLED", "AI_TIMEOUT_MS"]);
    const text = JSON.stringify(problems).toLowerCase();
    expect(text).not.toContain("gsk_");
    expect(text).not.toContain("999999");
  });

  it("refuses a key with spaces or line breaks without repeating it, and says so for the models using it", () => {
    for (const bad of ["gsk_SECRET\nPART2", "gsk_SECRET PART2", "gsk_SECRET\u0000X", "gsk_SECRET\rX"]) {
      const config = readAiConfig({ ...ENV, GROQ_API_KEY: bad });
      expect(config.keys.groq).toBeNull();
      expect(config.problems[0]).toEqual({
        variable: "GROQ_API_KEY",
        message: "GROQ_API_KEY has spaces, line breaks or other characters an API key cannot have; paste it again.",
        severity: "route",
      });
      expect(config.problems.map((p) => p.message)).toContain("AI_MODEL_TEXT uses groq, but GROQ_API_KEY is not a usable key.");
      expect(JSON.stringify(config.problems)).not.toContain("SECRET");
      expect(offReason(() => routeFor(config, "writing", { images: false }))).toBe("AI_MODEL_TEXT uses groq, but GROQ_API_KEY is not a usable key.");
    }
    // Trimmed at the ends, as before.
    expect(readAiConfig({ ...ENV, GROQ_API_KEY: "  gsk_test\n" }).keys.groq).toBe("gsk_test");
  });

  it("is off when no model is configured at all", () => {
    expect(aiStatus(readAiConfig({ AI_ENABLED: "true", GROQ_API_KEY: "k" }))).toEqual({
      on: false,
      reason: "The assistant is off: no model is configured (set AI_MODEL_TEXT).",
    });
  });

  it("names the real problem when the models that are set cannot be used", () => {
    expect(aiStatus(readAiConfig({ AI_ENABLED: "true", AI_MODEL_TEXT: "groq:openai/gpt-oss-120b" }))).toEqual({
      on: false,
      reason: "The assistant is off: AI_MODEL_TEXT uses groq, but GROQ_API_KEY is not set.",
    });
    expect(aiStatus(readAiConfig({ AI_ENABLED: "true", GROQ_API_KEY: "k", AI_MODEL_TEXT: "gpt-oss-120b" }))).toMatchObject({
      on: false,
      reason: expect.stringMatching(/^The assistant is off: AI_MODEL_TEXT must be written provider:model/),
    });
  });

  it("flags a model whose key is missing", () => {
    const config = readAiConfig({ ...ENV, GEMINI_API_KEY: "" });
    expect(config.problems.map((p) => p.message)).toEqual([
      "AI_MODEL_VISION uses gemini, but GEMINI_API_KEY is not set.",
      "AI_MODEL_VISION_STRONG uses gemini, but GEMINI_API_KEY is not set.",
      "AI_MODEL_FALLBACK_TEXT uses gemini, but GEMINI_API_KEY is not set.",
    ]);
    expect(config.problems.every((p) => p.severity === "route")).toBe(true);
  });

  it("refuses nvidia in production, and allows it for development evals", () => {
    const env = { ...ENV, NVIDIA_API_KEY: "nvapi-x", AI_MODEL_WRITING: "nvidia:openai/gpt-oss-120b" };
    const dev = readAiConfig({ ...env, NODE_ENV: "development" });
    expect(dev.models.get("AI_MODEL_WRITING")).toEqual({ provider: "nvidia", model: "openai/gpt-oss-120b" });
    expect(routeFor(dev, "writing", { images: false }).primary.provider).toBe("nvidia");

    const prod = readAiConfig({ ...env, NODE_ENV: "production" });
    expect(prod.models.has("AI_MODEL_WRITING")).toBe(false);
    expect(prod.problems).toContainEqual({
      variable: "AI_MODEL_WRITING",
      message: "AI_MODEL_WRITING uses nvidia, which is refused in production: NVIDIA's trial terms forbid production use and student data.",
      severity: "route",
    });
    expect(prod.problems.find((p) => p.variable === "NVIDIA_API_KEY")?.severity).toBe("warning");
    expect(offReason(() => routeFor(prod, "writing", { images: false }))).toContain("refused in production");
    // Other capabilities keep working.
    expect(routeFor(prod, "brief_decoder", { images: false }).primary).toEqual(TEXT);
  });

  it("fails closed: nvidia only when NODE_ENV is development or test and the deploy is not Vercel production or preview", () => {
    const env = { ...ENV, NVIDIA_API_KEY: "nvapi-x", AI_MODEL_WRITING: "nvidia:openai/gpt-oss-120b" };
    for (const NODE_ENV of ["development", "test", " Development ", "TEST"]) {
      expect(readAiConfig({ ...env, NODE_ENV }).models.has("AI_MODEL_WRITING"), NODE_ENV).toBe(true);
    }
    const refused: Env[] = [
      { NODE_ENV: "production" },
      { NODE_ENV: "Production" },
      { NODE_ENV: " production" },
      { NODE_ENV: undefined },
      { NODE_ENV: "" },
      { NODE_ENV: "staging" },
      { NODE_ENV: "development", VERCEL_ENV: "preview" },
      { NODE_ENV: "development", VERCEL_ENV: "Production" },
    ];
    for (const extra of refused) {
      const config = readAiConfig({ ...env, ...extra });
      expect(config.production, JSON.stringify(extra)).toBe(true);
      expect(config.models.has("AI_MODEL_WRITING"), JSON.stringify(extra)).toBe(false);
      expect(offReason(() => routeFor(config, "writing", { images: false }))).toContain("refused in production");
    }
    expect(isProductionEnv({ NODE_ENV: "development", VERCEL_ENV: "development" })).toBe(false);
  });

  it("warns about model variables it does not read, without turning anything off", () => {
    const config = readAiConfig({ ...ENV, AI_MODEL_WRTING: "groq:x" });
    expect(config.problems).toEqual([
      expect.objectContaining({ variable: "AI_MODEL_WRTING", severity: "warning" }),
    ]);
    expect(aiStatus(config)).toEqual({ on: true });
  });
});

describe("routeFor", () => {
  it("routes text capabilities to AI_MODEL_TEXT with AI_MODEL_FALLBACK_TEXT behind it", () => {
    for (const capability of ["brief_decoder", "research_partner", "provocations", "writing", "mock_jury", "range_critic", "technical_checker"] as const) {
      expect(route(ENV, capability, { images: false })).toEqual({
        primary: TEXT,
        fallback: LITE,
        primaryVar: "AI_MODEL_TEXT",
        fallbackVar: "AI_MODEL_FALLBACK_TEXT",
      });
    }
  });

  it("routes the fast slot to AI_MODEL_FAST, falling back to the full text model", () => {
    expect(route(ENV, "mock_jury", { images: false, slot: "fast" })).toMatchObject({ primary: FAST, fallback: TEXT });
    const noFast = { ...ENV, AI_MODEL_FAST: undefined };
    expect(route(noFast, "mock_jury", { images: false, slot: "fast" })).toMatchObject({ primary: TEXT, primaryVar: "AI_MODEL_TEXT", fallback: null });
  });

  it("routes pictures to AI_MODEL_VISION, and range_critic and technical_checker to AI_MODEL_VISION_STRONG", () => {
    expect(route(ENV, "brief_decoder", { images: true })).toEqual({ primary: LITE, fallback: null, primaryVar: "AI_MODEL_VISION", fallbackVar: null });
    expect(route(ENV, "range_critic", { images: true })).toEqual({ primary: STRONG, fallback: LITE, primaryVar: "AI_MODEL_VISION_STRONG", fallbackVar: "AI_MODEL_VISION" });
    expect(route(ENV, "technical_checker", { images: true }).primary).toEqual(STRONG);
    expect(route({ ...ENV, AI_MODEL_VISION_STRONG: "" }, "range_critic", { images: true })).toMatchObject({ primary: LITE, fallback: null });
  });

  it("turns pictures off, with the reason, when no vision model is set or it cannot read pictures", () => {
    const none = { ...ENV, AI_MODEL_VISION: "", AI_MODEL_VISION_STRONG: "" };
    expect(offReason(() => route(none, "brief_decoder", { images: true }))).toBe("brief_decoder cannot read pictures: AI_MODEL_VISION is not set.");
    expect(visionAvailable(readAiConfig(none), "brief_decoder")).toBe(false);
    expect(visionAvailable(readAiConfig(ENV), "brief_decoder")).toBe(true);
    // Text still works.
    expect(route(none, "brief_decoder", { images: false }).primary).toEqual(TEXT);

    const groqVision = { ...ENV, AI_MODEL_VISION: "groq:qwen/qwen3.8-27b" };
    expect(offReason(() => route(groqVision, "brief_decoder", { images: true }))).toBe(
      "AI_MODEL_VISION uses groq, which cannot read pictures; use a provider that can, such as gemini.",
    );
  });

  it("flags a vision slot on a provider that cannot read pictures at deploy time, and turns off only what uses it", () => {
    const visionOnGroq = { ...ENV, AI_MODEL_VISION: "groq:qwen/qwen3.8-27b", AI_MODEL_VISION_STRONG: "" };
    expect(checkAiConfig(visionOnGroq)).toEqual([
      {
        variable: "AI_MODEL_VISION",
        message: "AI_MODEL_VISION uses groq, which cannot read pictures; use a provider that can, such as gemini.",
        severity: "route",
      },
    ]);
    expect(visionAvailable(readAiConfig(visionOnGroq), "research_partner")).toBe(false);
    expect(route(visionOnGroq, "research_partner", { images: false }).primary).toEqual(TEXT);

    // A strong slot on Groq: range_critic's pictures are off with that reason (a bad variable
    // turns off what uses it, rather than quietly serving a weaker model); the rest still works.
    const strongOnGroq = { ...ENV, AI_MODEL_VISION_STRONG: "groq:openai/gpt-oss-120b" };
    expect(checkAiConfig(strongOnGroq).map((p) => p.variable)).toEqual(["AI_MODEL_VISION_STRONG"]);
    expect(offReason(() => route(strongOnGroq, "range_critic", { images: true }))).toBe(
      "AI_MODEL_VISION_STRONG uses groq, which cannot read pictures; use a provider that can, such as gemini.",
    );
    expect(route(strongOnGroq, "brief_decoder", { images: true }).primary).toEqual(LITE);
    expect(route(strongOnGroq, "range_critic", { images: false }).primary).toEqual(TEXT);
  });

  it("uses AI_MODEL_<CAPABILITY> and AI_FALLBACK_<CAPABILITY> overrides", () => {
    const env = { ...ENV, AI_MODEL_WRITING: "groq:openai/gpt-oss-20b", AI_FALLBACK_WRITING: "groq:openai/gpt-oss-120b" };
    expect(route(env, "writing", { images: false })).toEqual({
      primary: FAST,
      fallback: TEXT,
      primaryVar: "AI_MODEL_WRITING",
      fallbackVar: "AI_FALLBACK_WRITING",
    });
    expect(route(env, "mock_jury", { images: false }).primary).toEqual(TEXT);
  });

  it("keeps pictures on a vision model when the capability's override cannot read them", () => {
    const env = { ...ENV, AI_MODEL_BRIEF_DECODER: "groq:openai/gpt-oss-20b" };
    expect(route(env, "brief_decoder", { images: false }).primary).toEqual(FAST);
    expect(route(env, "brief_decoder", { images: true })).toMatchObject({ primary: LITE, primaryVar: "AI_MODEL_VISION" });
  });

  it("uses the override for the capability's own slot only, not for a fast call", () => {
    const env = { ...ENV, AI_MODEL_MOCK_JURY: "gemini:gemini-3.8-flash" };
    expect(route(env, "mock_jury", { images: false }).primary).toEqual(STRONG);
    expect(route(env, "mock_jury", { images: false, slot: "fast" }).primary).toEqual(FAST);
  });

  it("drops a fallback that is none, the primary itself, or unable to read the pictures", () => {
    expect(route({ ...ENV, AI_FALLBACK_WRITING: "none" }, "writing", { images: false })).toMatchObject({ fallback: null, fallbackVar: null });
    expect(route({ ...ENV, AI_MODEL_FALLBACK_TEXT: ENV.AI_MODEL_TEXT }, "writing", { images: false }).fallback).toBeNull();
    expect(route({ ...ENV, AI_MODEL_FALLBACK_TEXT: "" }, "writing", { images: false }).fallback).toBeNull();
    const groqFallback = { ...ENV, AI_FALLBACK_RANGE_CRITIC: "groq:openai/gpt-oss-20b" };
    // The capability's own fallback cannot read pictures, so the slot's default serves instead.
    expect(route(groqFallback, "range_critic", { images: true })).toMatchObject({ fallback: LITE, fallbackVar: "AI_MODEL_VISION" });
    expect(route(groqFallback, "range_critic", { images: false })).toMatchObject({ fallback: FAST, fallbackVar: "AI_FALLBACK_RANGE_CRITIC" });
  });

  it("goes without a fallback whose key is missing, and stops for a primary whose key is missing", () => {
    const noGemini = { ...ENV, GEMINI_API_KEY: undefined };
    expect(route(noGemini, "writing", { images: false })).toMatchObject({ primary: TEXT, fallback: null });
    expect(offReason(() => route(noGemini, "brief_decoder", { images: true }))).toBe("AI_MODEL_VISION uses gemini, but GEMINI_API_KEY is not set.");
    const noGroq = { ...ENV, GROQ_API_KEY: "" };
    expect(offReason(() => route(noGroq, "writing", { images: false }))).toBe("AI_MODEL_TEXT uses groq, but GROQ_API_KEY is not set.");
  });

  it("stops for a malformed model variable with its own message", () => {
    expect(offReason(() => route({ ...ENV, AI_MODEL_TEXT: "gpt-oss-120b" }, "writing", { images: false }))).toMatch(
      /^AI_MODEL_TEXT must be written provider:model/,
    );
    expect(offReason(() => route({ ...ENV, AI_MODEL_WRITING: "foo:bar" }, "writing", { images: false }))).toMatch(/AI_MODEL_WRITING names "foo"/);
  });

  it("stops everything when the kill switch is off", () => {
    expect(offReason(() => route({ ...ENV, AI_ENABLED: "false" }, "writing", { images: false }))).toBe(
      "The assistant is off: AI_ENABLED is not true.",
    );
  });
});

describe("checkAiConfig", () => {
  it("is empty for a clean env and lists every problem otherwise", () => {
    expect(checkAiConfig(ENV)).toEqual([]);
    const problems = checkAiConfig({ ...ENV, AI_ENABLED: "maybe", AI_MODEL_TEXT: "groq", AI_CACHE_DAYS: "week" });
    expect(problems.map((p) => p.variable).sort()).toEqual(["AI_CACHE_DAYS", "AI_ENABLED", "AI_MODEL_TEXT"]);
  });
});
