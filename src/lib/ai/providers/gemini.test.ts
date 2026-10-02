import { describe, expect, it } from "vitest";
import * as z from "zod";
import { wireSchema } from "../schema";
import type { AiRequest, Part, Reasoning } from "../types";
import { buildInteractionBody, GEMINI_INTERACTIONS_URL, geminiAdapter, interactionUsage, parseInteraction } from "./gemini";

// Fixture model ids only: the code never names one.
const ROUTE = { provider: "gemini", model: "gemini-3.5-flash-lite" } as const;
const themes = z.object({
  themes: z.array(z.object({ name: z.string().max(60), observation: z.string(), item_ids: z.array(z.string()).min(2).max(20) })).min(2).max(6),
  follow_up_questions: z.array(z.string()).max(4),
});

function request(parts: Part[], overrides: Partial<AiRequest> = {}): AiRequest {
  return {
    route: ROUTE,
    system: "SYSTEM PROMPT",
    parts,
    schemaName: "research_partner",
    schema: themes,
    reasoning: "low",
    maxOutputTokens: 2000,
    temperature: 0.4,
    signal: new AbortController().signal,
    ...overrides,
  };
}

const TEXT: Part = { kind: "text", text: "<student_data>\nItem item_1: laterite wall, Chennai\n</student_data>" };
const IMAGE_LOW: Part = { kind: "image", mime: "image/jpeg", base64: "QUJD", detail: "low", itemId: "item_1" };
const IMAGE_HIGH: Part = { kind: "image", mime: "image/webp", base64: "REVG", detail: "high", itemId: "item_2" };

const ANSWER = {
  themes: [{ name: "Laterite and rust", observation: "Warm earth tones recur.", item_ids: ["item_1", "item_2"] }],
  follow_up_questions: [],
};

// The shape of a completed interaction as the docs show it (thinking, google-search and tokens
// pages): a thought step, then the model_output step, a status and usage totals.
const INTERACTION_OK = {
  id: "v1_ChdGbVRrYVk",
  object: "interaction",
  model: "gemini-3.5-flash-lite",
  status: "completed",
  steps: [
    { type: "thought", summary: [{ type: "text", text: "Grouping the references by colour." }], signature: "EpoGCpcGAXLI2nx" },
    { type: "model_output", content: [{ type: "text", text: JSON.stringify(ANSWER) }] },
  ],
  usage: { total_tokens: 1530, total_input_tokens: 1062, total_output_tokens: 171, total_thought_tokens: 297, total_cached_tokens: 512 },
};

function fakeFetch(respond: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond();
  }) as typeof fetch;
  return { impl, calls };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("store:false on every Gemini request", () => {
  const variants: [string, AiRequest][] = [
    ["text only", request([TEXT])],
    ["one image", request([TEXT, IMAGE_LOW])],
    ["many images", request([TEXT, IMAGE_LOW, IMAGE_HIGH, IMAGE_LOW])],
    ["no parts", request([])],
    ...(["low", "medium", "high"] as Reasoning[]).map((r): [string, AiRequest] => [`reasoning ${r}`, request([TEXT], { reasoning: r })]),
  ];

  for (const [name, req] of variants) {
    it(`builds store:false (${name})`, () => {
      expect(buildInteractionBody(req).store).toBe(false);
    });
  }

  it("is in the body actually sent over the wire", async () => {
    for (const [, req] of variants) {
      const { impl, calls } = fakeFetch(() => json(INTERACTION_OK));
      await geminiAdapter.call(req, "gm_test_key", impl);
      const sent = JSON.parse(String(calls[0].init.body));
      expect(sent.store).toBe(false);
      expect(String(calls[0].init.body)).toContain('"store":false');
    }
  });
});

describe("buildInteractionBody", () => {
  it("matches the Interactions request: system_instruction, input parts, JSON response_format, generation_config", () => {
    expect(buildInteractionBody(request([TEXT, IMAGE_LOW, IMAGE_HIGH], { reasoning: "medium" }))).toEqual({
      model: "gemini-3.5-flash-lite",
      store: false,
      system_instruction: "SYSTEM PROMPT",
      input: [
        { type: "text", text: (TEXT as { text: string }).text },
        { type: "image", data: "QUJD", mime_type: "image/jpeg", resolution: "low" },
        { type: "image", data: "REVG", mime_type: "image/webp", resolution: "high" },
      ],
      response_format: { type: "text", mime_type: "application/json", schema: wireSchema(themes, "gemini") },
      generation_config: { thinking_level: "medium", max_output_tokens: 2000 },
    });
  });

  it("sends the Gemini wire schema (no maxLength, no $schema) and no temperature", () => {
    const body = buildInteractionBody(request([TEXT]));
    const text = JSON.stringify(body.response_format.schema);
    expect(text).not.toContain("maxLength");
    expect(text).not.toContain("$schema");
    // Array bounds go as a description hint (spike 2026-10-03, patch 01), never as minItems.
    expect(text).not.toContain("minItems");
    expect(text).not.toContain("maxItems");
    expect(text).toContain("2 to");
    expect("temperature" in body).toBe(false);
    expect("temperature" in body.generation_config).toBe(false);
  });
});

describe("parseInteraction", () => {
  it("reads the model_output text, skipping thoughts, and the usage totals", () => {
    const res = parseInteraction(INTERACTION_OK, ROUTE, 900);
    expect(JSON.parse(res.text)).toEqual(ANSWER);
    expect(res.usage).toEqual({ input: 1062, output: 171, reasoning: 297, cached: 512 });
    expect(res.usage.rawInput).toBeUndefined();
  });

  it("keeps raw_prompt_token as rawInput when the answer carries it (patch 05)", () => {
    const res = parseInteraction({ ...INTERACTION_OK, usage: { ...INTERACTION_OK.usage, raw_prompt_token: 3241 } }, ROUTE, 900);
    expect(res.usage).toEqual({ input: 1062, output: 171, reasoning: 297, cached: 512, rawInput: 3241 });
    expect([res.finish, res.route, res.latencyMs]).toEqual(["stop", ROUTE, 900]);
  });

  it("joins text split over several content blocks", () => {
    const split = { ...INTERACTION_OK, steps: [{ type: "model_output", content: [{ type: "text", text: '{"a":' }, { type: "text", text: "1}" }] }] };
    expect(parseInteraction(split, ROUTE, 0).text).toBe('{"a":1}');
  });

  it("also reads the older outputs[] shape and the SDKs' output_text", () => {
    expect(parseInteraction({ status: "completed", outputs: [{ type: "text", text: '{"a":2}' }] }, ROUTE, 0).text).toBe('{"a":2}');
    expect(parseInteraction({ output_text: '{"a":3}' }, ROUTE, 0)).toMatchObject({ text: '{"a":3}', finish: "stop" });
  });

  it("maps status incomplete (max_output_tokens reached) to length", () => {
    const cut = { ...INTERACTION_OK, status: "incomplete", steps: [{ type: "model_output", content: [{ type: "text", text: '{"themes":[' }] }] };
    expect(parseInteraction(cut, ROUTE, 0).finish).toBe("length");
  });

  it("treats an empty answer with a block reason as safety", () => {
    expect(parseInteraction({ status: "completed", steps: [], block_reason: "SAFETY" }, ROUTE, 0).finish).toBe("safety");
    expect(parseInteraction({ status: "blocked", steps: [] }, ROUTE, 0).finish).toBe("safety");
  });

  it("throws for a failed interaction", () => {
    expect(() => parseInteraction({ status: "failed", error: { message: "Internal error" } }, ROUTE, 0)).toThrow(
      expect.objectContaining({ kind: "unavailable" }),
    );
    expect(() => parseInteraction({ status: "failed", error: { message: "Response blocked: SAFETY" } }, ROUTE, 0)).toThrow(
      expect.objectContaining({ kind: "safety" }),
    );
  });

  it("reads usage with missing fields as zero", () => {
    expect(interactionUsage({ total_input_tokens: 62, total_output_tokens: 171 })).toEqual({ input: 62, output: 171, reasoning: 0, cached: 0 });
    expect(interactionUsage(undefined)).toEqual({ input: 0, output: 0, reasoning: 0, cached: 0 });
  });
});

describe("geminiAdapter.call", () => {
  it("posts to the Interactions endpoint with x-goog-api-key and no bearer token", async () => {
    const { impl, calls } = fakeFetch(() => json(INTERACTION_OK));
    const res = await geminiAdapter.call(request([TEXT, IMAGE_LOW]), "gm_test_key", impl);
    expect(calls[0].url).toBe(GEMINI_INTERACTIONS_URL);
    expect(GEMINI_INTERACTIONS_URL).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("gm_test_key");
    expect("Authorization" in headers).toBe(false);
    expect(String(calls[0].init.body)).not.toContain("gm_test_key");
    expect(res.usage.reasoning).toBe(297);
    expect(geminiAdapter.supportsImages).toBe(true);
  });

  it("classifies Google's errors", async () => {
    const badKey = { error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } };
    await expect(geminiAdapter.call(request([TEXT]), "k", fakeFetch(() => json(badKey, 400)).impl)).rejects.toMatchObject({ kind: "unauthorized" });
    const quota = { error: { code: 429, message: "Resource has been exhausted (e.g. check quota).", status: "RESOURCE_EXHAUSTED" } };
    await expect(geminiAdapter.call(request([TEXT]), "k", fakeFetch(() => json(quota, 429)).impl)).rejects.toMatchObject({ kind: "rate_limited" });
    const busy = { error: { code: 503, message: "The model is overloaded. Please try again later.", status: "UNAVAILABLE" } };
    await expect(geminiAdapter.call(request([TEXT]), "k", fakeFetch(() => json(busy, 503)).impl)).rejects.toMatchObject({ kind: "unavailable" });
    const gone = { error: { code: 404, message: "models/gemini-9 is not found for API version v1beta.", status: "NOT_FOUND" } };
    await expect(geminiAdapter.call(request([TEXT]), "k", fakeFetch(() => json(gone, 404)).impl)).rejects.toMatchObject({ name: "ModelGoneError", kind: "unavailable" });
  });

  it("refuses an unusable key before any network call, and never repeats a key in a thrown error", async () => {
    const { impl, calls } = fakeFetch(() => json(INTERACTION_OK));
    await expect(geminiAdapter.call(request([TEXT]), "AIza_SECRET\u0000X", impl)).rejects.toMatchObject({
      kind: "unauthorized",
      message: "gemini API key is empty or has spaces or line breaks",
    });
    expect(calls).toHaveLength(0);

    const quoting = (async (_url: string | URL | Request, init?: RequestInit) => {
      throw new TypeError(`Headers.append: "${(init?.headers as Record<string, string>)["x-goog-api-key"]}" is an invalid header value.`);
    }) as typeof fetch;
    const error = (await geminiAdapter.call(request([TEXT]), "AIza_SECRETKEY", quoting).catch((e: unknown) => e)) as Error;
    expect(error.message).not.toContain("SECRET");
    expect(error.message).toContain("[key]");
  });
});
