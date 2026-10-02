import { AiError, type AiErrorKind } from "./types";

// What a failed provider call means for the pipeline (run.ts): retry once, fall back, or stop.
// Statuses and bodies from the providers' docs (read 2026-10-02):
// - Groq (ai-research/groq/errors.md): 400, 401, 403, 404, 413, 422, 429 (with retry-after),
//   498 (flex capacity), 500, 502, 503; body { error: { message, type, code } }. A strict-mode
//   schema failure is a 400 "Generated JSON does not match the expected schema"
//   (code json_validate_failed): treated as invalid_output, so run.ts can repair it.
// - Gemini (troubleshooting page): retry 429 RESOURCE_EXHAUSTED and 503 UNAVAILABLE with backoff;
//   Google's error body is { error: { code, message, status } }. A bad API key comes back as a
//   400 INVALID_ARGUMENT with "API key not valid" / API_KEY_INVALID: treated as unauthorized.
// - A model that cannot serve at all (404, Groq's model_not_found or model_decommissioned, a
//   model blocked for this key, Google's NOT_FOUND): ModelGoneError, kind unavailable, never
//   retried on the same route but sent on to the fallback, which is a different model (judge.md:
//   "If GPT-OSS is withdrawn, text needs a fallback"). Groq's decommission body shape is from its
//   deprecations page and memory of its API, not a captured response.
// Retry once on rate_limited (429, 498) and unavailable (408, 5xx, timeouts, network errors);
// never on refused (400 and other 4xx), unauthorized (401, 403), safety or invalid_output.
//
// Keys never reach a message: a key with a line break makes Node's fetch throw "Headers.append:
// "Bearer <key>" is an invalid header value", so classifyThrown redacts the key it is given, and
// config.ts and the adapters refuse such keys before any call (isUsableApiKey).

export const RETRYABLE: ReadonlySet<AiErrorKind> = new Set(["rate_limited", "unavailable"]);

/** retry-after above this is not waited out: the retry would fail too, so run.ts falls back. */
export const MAX_RETRY_AFTER_MS = 5_000;

export function isRetryable(error: AiError): boolean {
  return RETRYABLE.has(error.kind);
}

/**
 * Our own per-call time limit ran out (run.ts). Kind unavailable; run.ts goes straight to the
 * fallback when there is one, since the timeout already used half of what was left.
 */
export class CallTimeoutError extends AiError {
  constructor(provider: string, limitMs: number | null = null) {
    super("unavailable", limitMs === null ? `${provider} timed out` : `${provider} did not answer within ${(limitMs / 1000).toFixed(1)} s`);
    this.name = "CallTimeoutError";
  }
}

/**
 * The route's model cannot serve at all: retired, unknown, or blocked for this key. Kind
 * unavailable, but never retried on the same route (retryDelayMs is null): the fallback is tried.
 */
export class ModelGoneError extends AiError {
  constructor(message: string, status: number | null) {
    super("unavailable", message, status, null);
    this.name = "ModelGoneError";
  }
}

/** A key can be sent in a header: visible ASCII only, no spaces, line breaks or NUL. */
export function isUsableApiKey(key: string | null | undefined): key is string {
  return typeof key === "string" && /^[\x21-\x7E]+$/.test(key);
}

/** Replaces a key, and any 6+ character piece of it, in a message. */
export function redactSecret(text: string, secret: string | null | undefined): string {
  if (!secret) return text;
  let out = text.split(secret).join("[key]");
  for (const piece of secret.split(/[^\x21-\x7E]+/)) {
    if (piece.length >= 6) out = out.split(piece).join("[key]");
  }
  return out;
}

/** Seconds from a retry-after header (delta-seconds or an HTTP date), or null. */
export function parseRetryAfter(value: string | null | undefined, nowMs: number = Date.now()): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, (date - nowMs) / 1000);
}

interface ErrorBody {
  message: string;
  code: string;
  status: string;
}

function readErrorBody(body: string): ErrorBody {
  const fallback = { message: body.trim().slice(0, 300), code: "", status: "" };
  try {
    const parsed: unknown = JSON.parse(body);
    const raw = Array.isArray(parsed) ? parsed[0] : parsed;
    const error = raw && typeof raw === "object" ? (raw as { error?: unknown }).error : undefined;
    if (!error || typeof error !== "object") return fallback;
    const e = error as Record<string, unknown>;
    return {
      message: typeof e.message === "string" ? e.message.slice(0, 300) : fallback.message,
      code: typeof e.code === "string" ? e.code : "",
      status: typeof e.status === "string" ? e.status : "",
    };
  } catch {
    return fallback;
  }
}

const SAFETY = /\b(safety|content[_ ]filter|blocked due to|prohibited content|blocklist)\b/i;
const BAD_KEY = /API_KEY_INVALID|API key not valid|invalid api key|UNAUTHENTICATED/i;
const SCHEMA_FAILED = /json_validate_failed|does not match the expected schema|failed to generate json/i;
const MODEL_GONE = /model_not_found|model_decommissioned|has been decommissioned|model_permission_blocked|does not exist or you do not have access/i;

/** The AiError for a non-2xx provider response. */
export function classifyHttpError(provider: string, status: number, body: string, headers?: Headers | null): AiError {
  const { message, code, status: googleStatus } = readErrorBody(body);
  const retryAfter = parseRetryAfter(headers?.get("retry-after"));
  const detail = `${provider} ${status}${googleStatus ? ` ${googleStatus}` : ""}${message ? `: ${message}` : ""}`;
  const all = `${message} ${code} ${googleStatus} ${body.slice(0, 2000)}`;

  if (status === 429 || status === 498 || googleStatus === "RESOURCE_EXHAUSTED") {
    return new AiError("rate_limited", detail, status, retryAfter);
  }
  if (status === 408 || status >= 500 || googleStatus === "UNAVAILABLE" || googleStatus === "DEADLINE_EXCEEDED") {
    return new AiError("unavailable", detail, status, retryAfter);
  }
  if (status === 404 || googleStatus === "NOT_FOUND" || MODEL_GONE.test(all)) {
    return new ModelGoneError(detail, status);
  }
  if (status === 401 || status === 403 || BAD_KEY.test(all)) {
    return new AiError("unauthorized", detail, status, null);
  }
  if (SCHEMA_FAILED.test(all)) return new AiError("invalid_output", detail, status, null);
  if (SAFETY.test(all)) return new AiError("safety", detail, status, null);
  return new AiError("refused", detail, status, null);
}

/**
 * The AiError for a thrown fetch (timeout, cancel, network) or anything unexpected. `secret`, the
 * key the call used, is redacted from the message (Node's header check quotes the header value).
 */
export function classifyThrown(provider: string, error: unknown, secret?: string | null): AiError {
  if (error instanceof AiError) return error;
  const name = error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
  const message = redactSecret(error instanceof Error ? error.message : String(error), secret);
  if (name === "TimeoutError") return new CallTimeoutError(provider);
  if (name === "AbortError") return new AiError("unavailable", `${provider} call was cancelled`);
  return new AiError("unavailable", `${provider} could not be reached: ${message}`.slice(0, 300));
}

/**
 * How long to wait before the one retry, or null when not to retry on this route (the provider
 * asked for longer than MAX_RETRY_AFTER_MS, or the model is gone). Without retry-after: 1 s plus
 * up to 1 s of jitter.
 */
export function retryDelayMs(error: AiError, random: () => number = Math.random): number | null {
  if (error instanceof ModelGoneError) return null;
  const jitter = Math.floor(random() * 250);
  if (error.retryAfter !== null) {
    const asked = error.retryAfter * 1000;
    if (asked > MAX_RETRY_AFTER_MS) return null;
    return Math.min(MAX_RETRY_AFTER_MS, asked + jitter);
  }
  return 1_000 + Math.floor(random() * 1_000);
}
