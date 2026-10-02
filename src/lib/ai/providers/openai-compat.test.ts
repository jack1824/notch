import { describe, expect, it } from "vitest";
import * as z from "zod";
import { wireSchema } from "../schema";
import { AiError, type AiRequest, type Part } from "../types";
import { buildChatBody, chatUsage, GROQ, groqAdapter, NVIDIA, nvidiaAdapter, parseChatResponse } from "./openai-compat";

// Fixture model ids only: the code never names one.
const ROUTE = { provider: "groq", model: "openai/gpt-oss-120b" } as const;
const feedback = z.object({ strong: z.string(), missing: z.string(), likely_follow_up: z.string().nullable() });

function request(parts: Part[], overrides: Partial<AiRequest> = {}): AiRequest {
  return {
    route: ROUTE,
    system: "SYSTEM PROMPT",
    parts,
    schemaName: "mock_jury",
    schema: feedback,
    reasoning: "low",
    maxOutputTokens: 800,
    temperature: 0.3,
    signal: new AbortController().signal,
    ...overrides,
  };
}

const TEXT: Part[] = [
  { kind: "text", text: "<student_data>\nProject: Monsoon, reworked in khadi\n</student_data>" },
  { kind: "text", text: "<student_data>\nMy answer about the Bagru printers.\n</student_data>" },
];
const IMAGE: Part = { kind: "image", mime: "image/jpeg", base64: "QUJD", detail: "low", itemId: "item_1" };

// The shape of a Groq chat completion (ai-research/groq/api-reference.md, CompletionUsage).
const ANSWER = { strong: "You named the artisans' role.", missing: "What you would do differently.", likely_follow_up: null };
const GROQ_OK = {
  id: "chatcmpl-f51b2cd2-bef7-417e-964e-a08f0b513c22",
  object: "chat.completion",
  created: 1730241104,
  model: "openai/gpt-oss-120b",
  choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(ANSWER) }, logprobs: null, finish_reason: "stop" }],
  usage: {
    queue_time: 0.037,
    prompt_tokens: 1800,
    prompt_time: 0.0007,
    completion_tokens: 420,
    completion_time: 0.46,
    total_tokens: 2220,
    total_time: 0.47,
    prompt_tokens_details: { cached_tokens: 1024 },
    completion_tokens_details: { reasoning_tokens: 300 },
  },
  system_fingerprint: "fp_179b0f92c9",
  x_groq: { id: "req_01jbd6g2qdfw2adyrt2az8hz4w" },
};

function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond();
  }) as typeof fetch;
  return { impl, calls };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("buildChatBody (Groq)", () => {
  it("sends one system and one user message, strict json_schema, low reasoning, hidden reasoning", () => {
    const body = buildChatBody(GROQ, request(TEXT));
    expect(body).toEqual({
      model: "openai/gpt-oss-120b",
      messages: [
        { role: "system", content: "SYSTEM PROMPT" },
        { role: "user", content: `${(TEXT[0] as { text: string }).text}\n\n${(TEXT[1] as { text: string }).text}` },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "mock_jury", strict: true, schema: wireSchema(feedback, "strict") },
      },
      temperature: 0.3,
      max_completion_tokens: 800,
      stream: false,
      reasoning_effort: "low",
      include_reasoning: false,
    });
    // GPT-OSS rejects reasoning_format (Groq's reasoning page); it is mutually exclusive with include_reasoning.
    expect("reasoning_format" in body).toBe(false);
    expect("tools" in body).toBe(false);
  });

  it("passes the reasoning level through", () => {
    expect(buildChatBody(GROQ, request(TEXT, { reasoning: "high" })).reasoning_effort).toBe("high");
  });

  it("never sends Groq an image", () => {
    expect(() => buildChatBody(GROQ, request([...TEXT, IMAGE]))).toThrow(AiError);
    expect(() => buildChatBody(GROQ, request([IMAGE]))).toThrow(expect.objectContaining({ kind: "refused" }));
  });
});

describe("buildChatBody (NVIDIA, dev evals only)", () => {
  it("sends images as data URLs and uses max_tokens, without reasoning fields", () => {
    const body = buildChatBody(NVIDIA, request([TEXT[0], IMAGE], { route: { provider: "nvidia", model: "google/gemma-4-31b-it" } }));
    expect(body.messages).toEqual([
      { role: "system", content: "SYSTEM PROMPT" },
      {
        role: "user",
        content: [
          { type: "text", text: (TEXT[0] as { text: string }).text },
          { type: "image_url", image_url: { url: "data:image/jpeg;base64,QUJD" } },
        ],
      },
    ]);
    expect(body.max_tokens).toBe(800);
    expect("max_completion_tokens" in body).toBe(false);
    expect("reasoning_effort" in body).toBe(false);
  });
});

describe("parseChatResponse", () => {
  it("reads the text, and counts reasoning apart from the visible output", () => {
    const res = parseChatResponse(GROQ_OK, ROUTE, 512);
    expect(JSON.parse(res.text)).toEqual(ANSWER);
    expect(res.usage).toEqual({ input: 1800, output: 120, reasoning: 300, cached: 1024 });
    expect([res.finish, res.route, res.latencyMs]).toEqual(["stop", ROUTE, 512]);
  });

  it("maps finish reasons", () => {
    const withReason = (finish_reason: string) => ({ ...GROQ_OK, choices: [{ ...GROQ_OK.choices[0], finish_reason }] });
    expect(parseChatResponse(withReason("length"), ROUTE, 0).finish).toBe("length");
    expect(parseChatResponse(withReason("content_filter"), ROUTE, 0).finish).toBe("safety");
    expect(parseChatResponse(withReason("tool_calls"), ROUTE, 0).finish).toBe("other");
  });

  it("copes with missing usage details and empty content", () => {
    expect(chatUsage({ prompt_tokens: 18, completion_tokens: 556, total_tokens: 574 })).toEqual({ input: 18, output: 556, reasoning: 0, cached: 0 });
    const empty = { choices: [{ message: { role: "assistant", content: null }, finish_reason: "stop" }] };
    expect(parseChatResponse(empty, ROUTE, 0).text).toBe("");
    expect(() => parseChatResponse({ choices: [] }, ROUTE, 0)).toThrow(AiError);
  });
});

describe("groqAdapter.call", () => {
  it("posts to Groq's chat completions with a bearer key and returns the parsed answer", async () => {
    const { impl, calls } = fakeFetch(() => json(GROQ_OK));
    const res = await groqAdapter.call(request(TEXT), "gsk_test_key", impl);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(calls[0].init.method).toBe("POST");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer gsk_test_key");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(String(calls[0].init.body))).toEqual(buildChatBody(GROQ, request(TEXT)));
    expect(String(calls[0].init.body)).not.toContain("gsk_test_key");
    expect(res.usage.reasoning).toBe(300);
    expect(groqAdapter.supportsImages).toBe(false);
  });

  it("turns a 429 with retry-after into a rate_limited AiError", async () => {
    const body = { error: { message: "Rate limit reached for model `openai/gpt-oss-120b` on tokens per minute (TPM)", type: "tokens", code: "rate_limit_exceeded" } };
    const { impl } = fakeFetch(() => json(body, 429, { "retry-after": "3" }));
    await expect(groqAdapter.call(request(TEXT), "k", impl)).rejects.toMatchObject({ kind: "rate_limited", status: 429, retryAfter: 3 });
  });

  it("turns a strict schema failure into invalid_output and a bad key into unauthorized", async () => {
    const schemaFail = { error: { message: "Generated JSON does not match the expected schema. Please adjust your prompt.", type: "invalid_request_error", code: "json_validate_failed" } };
    await expect(groqAdapter.call(request(TEXT), "k", fakeFetch(() => json(schemaFail, 400)).impl)).rejects.toMatchObject({ kind: "invalid_output" });
    const badKey = { error: { message: "Invalid API Key", type: "invalid_request_error", code: "invalid_api_key" } };
    await expect(groqAdapter.call(request(TEXT), "k", fakeFetch(() => json(badKey, 401)).impl)).rejects.toMatchObject({ kind: "unauthorized" });
  });

  it("turns a timeout or network failure into unavailable", async () => {
    const timeout = (async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }) as typeof fetch;
    await expect(groqAdapter.call(request(TEXT), "k", timeout)).rejects.toMatchObject({ kind: "unavailable", message: "groq timed out" });
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await expect(groqAdapter.call(request(TEXT), "k", down)).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("refuses images before any network call", async () => {
    const { impl, calls } = fakeFetch(() => json(GROQ_OK));
    await expect(groqAdapter.call(request([IMAGE]), "k", impl)).rejects.toMatchObject({ kind: "refused" });
    expect(calls).toHaveLength(0);
  });

  it("refuses a key with a line break or space before any network call, without repeating it", async () => {
    for (const key of ["gsk_SECRET\nPART2", "gsk_SECRET PART2", ""]) {
      const { impl, calls } = fakeFetch(() => json(GROQ_OK));
      const error = (await groqAdapter.call(request(TEXT), key, impl).catch((e: unknown) => e)) as AiError;
      expect(error).toMatchObject({ kind: "unauthorized", message: "groq API key is empty or has spaces or line breaks" });
      expect(calls).toHaveLength(0);
    }
  });

  it("removes the key from a thrown fetch error that quotes it", async () => {
    const quoting = (async (_url: string | URL | Request, init?: RequestInit) => {
      const auth = (init?.headers as Record<string, string>).Authorization;
      throw new TypeError(`Headers.append: "${auth}" is an invalid header value.`);
    }) as typeof fetch;
    const error = (await groqAdapter.call(request(TEXT), "gsk_SECRETKEY123", quoting).catch((e: unknown) => e)) as AiError;
    expect(error.kind).toBe("unavailable");
    expect(error.message).toBe('groq could not be reached: Headers.append: "Bearer [key]" is an invalid header value.');
  });

  it("treats a retired model as gone, so the pipeline moves to the fallback", async () => {
    const gone = { error: { message: "The model `openai/gpt-oss-120b` does not exist or you do not have access to it.", type: "invalid_request_error", code: "model_not_found" } };
    await expect(groqAdapter.call(request(TEXT), "k", fakeFetch(() => json(gone, 404)).impl)).rejects.toMatchObject({ name: "ModelGoneError", kind: "unavailable" });
  });
});

describe("nvidiaAdapter.call", () => {
  it("posts to NVIDIA's endpoint", async () => {
    const { impl, calls } = fakeFetch(() => json(GROQ_OK));
    await nvidiaAdapter.call(request(TEXT, { route: { provider: "nvidia", model: "openai/gpt-oss-120b" } }), "nvapi-test", impl);
    expect(calls[0].url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer nvapi-test");
  });
});
