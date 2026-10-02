import { classifyHttpError, classifyThrown, isUsableApiKey } from "../retry";
import { wireSchema } from "../schema";
import { AiError, type AiRequest, type AiResponse, type ModelRoute, type ProviderAdapter, type Usage } from "../types";

// Gemini through the Interactions API over fetch, no SDK (BRANCH_AI_PLAN §7.2: accounts are 18+,
// free keys for the prototype, the paid tier before real students' unpublished work goes through).
// Shapes from the saved Google pages in ai-research/raw (doc-interactions, doc-structured-output,
// doc-image-understanding, doc-media-resolution, doc-thinking, doc-tokens, doc-google-search;
// read 2026-10-02):
//
//   POST https://generativelanguage.googleapis.com/v1beta/interactions   x-goog-api-key: <key>
//   { model, store: false, system_instruction: "<string>",
//     input: [{ type: "text", text }, { type: "image", data, mime_type, resolution }],
//     response_format: { type: "text", mime_type: "application/json", schema },
//     generation_config: { thinking_level, max_output_tokens } }
//
// store:false on EVERY request: the API otherwise keeps each interaction for 55 days on the paid
// tier. buildInteractionBody sets it last so nothing can override it, call() refuses to send a
// body without it, and gemini.test.ts fails if it is ever missing.
//
// Temperature is not sent: Google recommends keeping Gemini 3 at its default of 1.0 (lower
// values can cause looping). max_output_tokens includes thinking tokens; hitting it ends the
// interaction with status "incomplete".
//
// NOT CONFIRMED (the judge's spike settles it with one curl): the full REST response shape.
// The docs show `steps[]` with `{ type: "model_output", content: [{ type: "text", text }] }`,
// a top-level `status` ("completed", "incomplete", "in_progress") and `usage` with
// total_input_tokens, total_output_tokens, total_thought_tokens and total_cached_tokens; the
// SDKs' `output_text` and the pre-May-2026 `outputs[]` are read too. How a safety block looks
// in an interaction is not documented. All of that is isolated in parseInteraction below.

export const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

type InputPart =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mime_type: string; resolution: "low" | "medium" | "high" };

export interface InteractionBody {
  model: string;
  store: false;
  system_instruction: string;
  input: InputPart[];
  response_format: { type: "text"; mime_type: "application/json"; schema: Record<string, unknown> };
  generation_config: { thinking_level: AiRequest["reasoning"]; max_output_tokens: number };
}

/** The Interactions request body (pure, so tests can inspect it). store is always false. */
export function buildInteractionBody(request: AiRequest): InteractionBody {
  const input = request.parts.map(
    (part): InputPart =>
      part.kind === "text"
        ? { type: "text", text: part.text }
        : { type: "image", data: part.base64, mime_type: part.mime, resolution: part.detail },
  );
  const body = {
    model: request.route.model,
    system_instruction: request.system,
    input,
    response_format: { type: "text", mime_type: "application/json", schema: wireSchema(request.schema, "gemini") },
    generation_config: { thinking_level: request.reasoning, max_output_tokens: request.maxOutputTokens },
  } as const;
  return { ...body, store: false };
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function field(value: unknown, key: string): unknown {
  return value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
}

function textOf(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .filter((c) => field(c, "type") === "text" && typeof field(c, "text") === "string")
    .map((c) => field(c, "text") as string)
    .join("");
}

/**
 * Usage from an interaction's `usage`: thought tokens are billed as output. `raw_prompt_token`
 * (seen in every spike answer, 2026-10-03; not in the docs) is the prompt the model read with
 * the system instruction and schema, often far above total_input_tokens: kept as rawInput so
 * the log shows both (patch 05), and left out when an answer does not carry it.
 */
export function interactionUsage(usage: unknown): Usage {
  const out: Usage = {
    input: num(field(usage, "total_input_tokens")),
    output: num(field(usage, "total_output_tokens")),
    reasoning: num(field(usage, "total_thought_tokens")),
    cached: num(field(usage, "total_cached_tokens")),
  };
  const raw = field(usage, "raw_prompt_token");
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) out.rawInput = raw;
  return out;
}

const SAFETY = /SAFETY|BLOCKLIST|PROHIBITED|SPII|blocked/i;

/** The answer text, finish and usage of an interaction. The one place that knows its shape. */
export function parseInteraction(json: unknown, route: ModelRoute, latencyMs: number): AiResponse {
  const status = field(json, "status");
  if (status === "failed" || status === "cancelled") {
    const raw = field(field(json, "error"), "message");
    const message = typeof raw === "string" ? raw.slice(0, 300) : "";
    const kind = SAFETY.test(message) ? "safety" : "unavailable";
    throw new AiError(kind, `gemini interaction ${status}${message ? `: ${message}` : ""}`);
  }

  let text = "";
  const steps = field(json, "steps");
  if (Array.isArray(steps)) {
    text = steps
      .filter((s) => field(s, "type") === "model_output")
      .map((s) => textOf(field(s, "content")))
      .join("");
  }
  if (!text) {
    const outputs = field(json, "outputs");
    if (Array.isArray(outputs)) text = textOf(outputs);
  }
  if (!text && typeof field(json, "output_text") === "string") text = field(json, "output_text") as string;

  const blockSignals = [field(json, "block_reason"), field(json, "finish_reason"), field(field(json, "prompt_feedback"), "block_reason")]
    .filter((v): v is string => typeof v === "string")
    .join(" ");

  let finish: AiResponse["finish"];
  if (!text && (status === "blocked" || SAFETY.test(blockSignals))) finish = "safety";
  else if (status === "incomplete") finish = "length";
  else if (status === "completed" || (status === undefined && text)) finish = "stop";
  else finish = "other";

  return { text, usage: interactionUsage(field(json, "usage")), finish, route, latencyMs };
}

export const geminiAdapter: ProviderAdapter = {
  id: "gemini",
  supportsImages: true,
  async call(request, apiKey, fetchImpl = fetch) {
    const body = buildInteractionBody(request);
    if (body.store !== false) throw new AiError("refused", "gemini requests must set store:false");
    // A key Node cannot put in a header would come back quoted in fetch's error: refuse it here.
    if (!isUsableApiKey(apiKey)) throw new AiError("unauthorized", "gemini API key is empty or has spaces or line breaks");
    const started = performance.now();
    let response: Response;
    try {
      response = await fetchImpl(GEMINI_INTERACTIONS_URL, {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: request.signal,
      });
    } catch (error) {
      throw classifyThrown("gemini", error, apiKey);
    }
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw classifyHttpError("gemini", response.status, text, response.headers);
    }
    let json: unknown;
    try {
      json = await response.json();
    } catch (error) {
      throw classifyThrown("gemini", error, apiKey);
    }
    return parseInteraction(json, request.route, Math.round(performance.now() - started));
  },
};
