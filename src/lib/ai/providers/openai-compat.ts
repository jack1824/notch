import { classifyHttpError, classifyThrown, isUsableApiKey } from "../retry";
import { wireSchema } from "../schema";
import { AiError, type AiRequest, type AiResponse, type ModelRoute, type ProviderAdapter, type Usage } from "../types";

// OpenAI-compatible chat completions over fetch, no SDK: Groq for all text (BRANCH_AI_PLAN
// §7.2), and NVIDIA's hosted catalog for the developer's offline evals on made-up fixtures only
// (config.ts refuses nvidia in production). Shapes from ai-research/groq/api-reference.md,
// structured-outputs.md, reasoning.md and vision.md (read 2026-10-02).
//
// Request: a system message, then one user message (a string, or text and image_url parts where
// the provider reads images); response_format json_schema with strict:true and the strict wire
// schema (schema.ts); stream false. Groq also gets reasoning_effort (low | medium | high: what
// GPT-OSS accepts, and Qwen 3.8 too) and max_completion_tokens.
//
// Hiding the reasoning: judge.md says `reasoning_format: "hidden"`, but Groq's reasoning page
// says GPT-OSS models do not support reasoning_format and use `include_reasoning: false` instead
// (the two are mutually exclusive). We send include_reasoning:false, which every Groq reasoning
// model takes; GROQ_REASONING below is the one place to change if the spike shows otherwise.
//
// Usage: prompt_tokens includes cached tokens (prompt_tokens_details.cached_tokens) and
// completion_tokens includes reasoning (completion_tokens_details.reasoning_tokens), so
// `output` here is completion minus reasoning: the visible answer, as Gemini reports it.

export interface OpenAiCompatDialect {
  id: "groq" | "nvidia";
  url: string;
  /** Whether image parts may be sent. Groq: never (its only vision model is a preview). */
  supportsImages: boolean;
  /** The extra request fields for a reasoning level. */
  reasoning(level: AiRequest["reasoning"]): Record<string, unknown>;
  maxTokensField: "max_completion_tokens" | "max_tokens";
}

export const GROQ_REASONING = (level: AiRequest["reasoning"]) => ({ reasoning_effort: level, include_reasoning: false });

export const GROQ: OpenAiCompatDialect = {
  id: "groq",
  url: "https://api.groq.com/openai/v1/chat/completions",
  supportsImages: false,
  reasoning: GROQ_REASONING,
  maxTokensField: "max_completion_tokens",
};

/** Dev-only evals (NVIDIA's trial terms forbid production and student data). */
export const NVIDIA: OpenAiCompatDialect = {
  id: "nvidia",
  url: "https://integrate.api.nvidia.com/v1/chat/completions",
  supportsImages: true,
  // Reasoning controls differ per hosted model (design/nvidia.md); leave each model's default.
  reasoning: () => ({}),
  maxTokensField: "max_tokens",
};

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

/** The chat completions body for a request (pure, so tests can inspect it). */
export function buildChatBody(dialect: OpenAiCompatDialect, request: AiRequest): Record<string, unknown> {
  const hasImages = request.parts.some((p) => p.kind === "image");
  if (hasImages && !dialect.supportsImages) {
    throw new AiError("refused", `${dialect.id} cannot be sent images; route this request to a vision provider`);
  }

  let content: string | ContentPart[];
  if (hasImages) {
    content = request.parts.map((part): ContentPart =>
      part.kind === "text"
        ? { type: "text", text: part.text }
        : { type: "image_url", image_url: { url: `data:${part.mime};base64,${part.base64}` } },
    );
  } else {
    content = request.parts.map((part) => (part.kind === "text" ? part.text : "")).join("\n\n");
  }

  return {
    model: request.route.model,
    messages: [
      { role: "system", content: request.system },
      { role: "user", content },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: request.schemaName, strict: true, schema: wireSchema(request.schema, "strict") },
    },
    temperature: request.temperature,
    [dialect.maxTokensField]: request.maxOutputTokens,
    stream: false,
    ...dialect.reasoning(request.reasoning),
  };
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function field(value: unknown, key: string): unknown {
  return value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
}

/** Usage from a chat completion's `usage` object. */
export function chatUsage(usage: unknown): Usage {
  const completion = num(field(usage, "completion_tokens"));
  const reasoning = num(field(field(usage, "completion_tokens_details"), "reasoning_tokens"));
  return {
    input: num(field(usage, "prompt_tokens")),
    output: Math.max(0, completion - reasoning),
    reasoning,
    cached: num(field(field(usage, "prompt_tokens_details"), "cached_tokens")),
  };
}

/** The answer text, finish reason and usage of a chat completion. */
export function parseChatResponse(json: unknown, route: ModelRoute, latencyMs: number): AiResponse {
  const choices = field(json, "choices");
  const choice = Array.isArray(choices) ? choices[0] : undefined;
  if (!choice) throw new AiError("unavailable", `${route.provider} returned no choices`);
  const message = field(choice, "message");
  const content = field(message, "content");
  const reason = field(choice, "finish_reason");
  const finish: AiResponse["finish"] =
    reason === "stop" ? "stop" : reason === "length" ? "length" : reason === "content_filter" ? "safety" : "other";
  return {
    text: typeof content === "string" ? content : "",
    usage: chatUsage(field(json, "usage")),
    finish,
    route,
    latencyMs,
  };
}

export function createOpenAiCompatAdapter(dialect: OpenAiCompatDialect): ProviderAdapter {
  return {
    id: dialect.id,
    supportsImages: dialect.supportsImages,
    async call(request, apiKey, fetchImpl = fetch) {
      const body = buildChatBody(dialect, request);
      // A key Node cannot put in a header would come back quoted in fetch's error: refuse it here.
      if (!isUsableApiKey(apiKey)) throw new AiError("unauthorized", `${dialect.id} API key is empty or has spaces or line breaks`);
      const started = performance.now();
      let response: Response;
      try {
        response = await fetchImpl(dialect.url, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: request.signal,
        });
      } catch (error) {
        throw classifyThrown(dialect.id, error, apiKey);
      }
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw classifyHttpError(dialect.id, response.status, text, response.headers);
      }
      let json: unknown;
      try {
        json = await response.json();
      } catch (error) {
        throw classifyThrown(dialect.id, error, apiKey);
      }
      return parseChatResponse(json, request.route, Math.round(performance.now() - started));
    },
  };
}

export const groqAdapter = createOpenAiCompatAdapter(GROQ);
export const nvidiaAdapter = createOpenAiCompatAdapter(NVIDIA);
