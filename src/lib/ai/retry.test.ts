import { describe, expect, it } from "vitest";
import {
  CallTimeoutError,
  classifyHttpError,
  classifyThrown,
  isRetryable,
  isUsableApiKey,
  MAX_RETRY_AFTER_MS,
  ModelGoneError,
  parseRetryAfter,
  redactSecret,
  retryDelayMs,
} from "./retry";
import { AiError } from "./types";

const groqError = (message: string, type = "invalid_request_error", code?: string) =>
  JSON.stringify({ error: { message, type, ...(code ? { code } : {}) } });
const googleError = (code: number, status: string, message: string) => JSON.stringify({ error: { code, message, status } });

describe("classifyHttpError", () => {
  it("treats 429 and Groq's 498 as rate limits, keeping retry-after", () => {
    const e = classifyHttpError("groq", 429, groqError("Rate limit reached for model", "tokens"), new Headers({ "retry-after": "2" }));
    expect(e).toBeInstanceOf(AiError);
    expect([e.kind, e.status, e.retryAfter]).toEqual(["rate_limited", 429, 2]);
    expect(e.message).toContain("Rate limit reached");
    expect(classifyHttpError("groq", 498, groqError("Flex tier capacity exceeded")).kind).toBe("rate_limited");
    expect(classifyHttpError("gemini", 429, googleError(429, "RESOURCE_EXHAUSTED", "Quota exceeded")).kind).toBe("rate_limited");
  });

  it("treats 408 and 5xx as unavailable", () => {
    for (const status of [408, 500, 502, 503, 504]) {
      expect(classifyHttpError("groq", status, "").kind).toBe("unavailable");
    }
    expect(classifyHttpError("gemini", 503, googleError(503, "UNAVAILABLE", "The model is overloaded")).kind).toBe("unavailable");
  });

  it("treats 401, 403 and Google's invalid-key 400 as key problems", () => {
    expect(classifyHttpError("groq", 401, groqError("Invalid API Key", "invalid_request_error", "invalid_api_key")).kind).toBe("unauthorized");
    expect(classifyHttpError("groq", 403, groqError("Model is blocked by your organization")).kind).toBe("unauthorized");
    const google = googleError(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.");
    expect(classifyHttpError("gemini", 400, google).kind).toBe("unauthorized");
  });

  it("treats other 400s as refused, never retried", () => {
    const e = classifyHttpError("groq", 400, groqError("'messages' : property 'messages' is missing"));
    expect(e.kind).toBe("refused");
    expect(isRetryable(e)).toBe(false);
    expect(classifyHttpError("groq", 413, "Request Entity Too Large").kind).toBe("refused");
    expect(classifyHttpError("gemini", 400, googleError(400, "INVALID_ARGUMENT", "Invalid JSON payload")).kind).toBe("refused");
  });

  it("recognises safety blocks and Groq's schema failures", () => {
    expect(classifyHttpError("gemini", 400, googleError(400, "INVALID_ARGUMENT", "Request blocked due to SAFETY")).kind).toBe("safety");
    const schema = groqError("Generated JSON does not match the expected schema. Please adjust your prompt.", "invalid_request_error", "json_validate_failed");
    expect(classifyHttpError("groq", 400, schema).kind).toBe("invalid_output");
  });

  it("treats a retired, unknown or blocked model as gone: unavailable, no retry, on to the fallback", () => {
    const gone = [
      classifyHttpError("groq", 404, groqError("The model `openai/gpt-oss-120b` does not exist or you do not have access to it.", "invalid_request_error", "model_not_found")),
      classifyHttpError("groq", 400, groqError("The model `qwen/qwen3.6-32b` has been decommissioned and is no longer supported.", "invalid_request_error", "model_decommissioned")),
      // groq/model-permissions.md
      classifyHttpError("groq", 403, groqError("The model `openai/gpt-oss-120b` is blocked at the organization level.", "permissions_error", "model_permission_blocked_org")),
      classifyHttpError("gemini", 404, googleError(404, "NOT_FOUND", "models/gemini-9 is not found for API version v1beta")),
      classifyHttpError("groq", 404, ""),
    ];
    for (const e of gone) {
      expect(e).toBeInstanceOf(ModelGoneError);
      expect(e.kind).toBe("unavailable");
      expect(isRetryable(e)).toBe(true);
      expect(retryDelayMs(e, () => 0)).toBeNull();
    }
    expect(gone[0].message).toBe("groq 404: The model `openai/gpt-oss-120b` does not exist or you do not have access to it.");
    // A plain 403 is still a key problem.
    expect(classifyHttpError("groq", 403, groqError("Forbidden")).kind).toBe("unauthorized");
  });

  it("copes with a body that is not JSON", () => {
    const e = classifyHttpError("groq", 502, "<html>Bad gateway</html>");
    expect(e.kind).toBe("unavailable");
    expect(e.message).toContain("Bad gateway");
  });
});

describe("classifyThrown", () => {
  it("maps timeouts, cancels and network errors to unavailable", () => {
    const timeout = classifyThrown("groq", new DOMException("signal timed out", "TimeoutError"));
    expect(timeout).toBeInstanceOf(CallTimeoutError);
    expect([timeout.kind, timeout.message]).toEqual(["unavailable", "groq timed out"]);
    expect(new CallTimeoutError("gemini", 22_500).message).toBe("gemini did not answer within 22.5 s");
    expect(classifyThrown("groq", new DOMException("aborted", "AbortError")).message).toBe("groq call was cancelled");
    const network = classifyThrown("gemini", new TypeError("fetch failed"));
    expect([network.kind, network.message]).toEqual(["unavailable", "gemini could not be reached: fetch failed"]);
  });

  it("never lets the key into the message, even when Node quotes a header that holds it", () => {
    // Node 22: new Headers({ Authorization: "Bearer gsk_SECRET\nPART2" }) throws this.
    const header = new TypeError('Headers.append: "Bearer gsk_SECRETKEY\nPART2XYZ" is an invalid header value.');
    const e = classifyThrown("groq", header, "gsk_SECRETKEY\nPART2XYZ");
    expect(e.message).not.toContain("SECRET");
    expect(e.message).not.toContain("PART2XYZ");
    expect(e.message).toContain("[key]");
    expect(classifyThrown("groq", new TypeError("fetch failed: gsk_abcdefgh"), "gsk_abcdefgh").message).toBe("groq could not be reached: fetch failed: [key]");
  });

  it("passes an AiError through unchanged", () => {
    const original = new AiError("refused", "nope", 400);
    expect(classifyThrown("groq", original)).toBe(original);
  });
});

describe("isUsableApiKey and redactSecret", () => {
  it("accepts only visible ASCII without spaces", () => {
    expect(isUsableApiKey("gsk_abc123")).toBe(true);
    expect(isUsableApiKey("AIzaSy-abc_123")).toBe(true);
    for (const bad of ["", "gsk abc", "gsk\nabc", "gsk\u0000", "gsk\r", "gsk\tabc", "gsk_é", null, undefined]) {
      expect(isUsableApiKey(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it("redacts the key and each long piece of it, and leaves other text alone", () => {
    expect(redactSecret("a gsk_SECRET b", "gsk_SECRET")).toBe("a [key] b");
    expect(redactSecret("x gsk_SECRET y PART22 z", "gsk_SECRET\nPART22")).toBe("x [key] y [key] z");
    expect(redactSecret("nothing here", null)).toBe("nothing here");
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("3")).toBe(3);
    expect(parseRetryAfter("1.5")).toBe(1.5);
    const now = Date.parse("2026-10-02T10:00:00Z");
    expect(parseRetryAfter("Fri, 02 Oct 2026 10:00:04 GMT", now)).toBe(4);
    expect(parseRetryAfter("Fri, 02 Oct 2026 09:59:00 GMT", now)).toBe(0);
  });

  it("ignores what it cannot read", () => {
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("")).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
  });
});

describe("retryDelayMs", () => {
  it("backs off 1 to 2 s with jitter when the provider gives no retry-after", () => {
    const e = new AiError("unavailable", "x", 503);
    expect(retryDelayMs(e, () => 0)).toBe(1000);
    expect(retryDelayMs(e, () => 0.5)).toBe(1500);
    expect(retryDelayMs(e, () => 0.999)).toBe(1999);
  });

  it("honours retry-after up to 5 s", () => {
    expect(retryDelayMs(new AiError("rate_limited", "x", 429, 2), () => 0)).toBe(2000);
    expect(retryDelayMs(new AiError("rate_limited", "x", 429, 2), () => 0.5)).toBe(2125);
    expect(retryDelayMs(new AiError("rate_limited", "x", 429, 5), () => 0.99)).toBe(MAX_RETRY_AFTER_MS);
  });

  it("does not wait out a longer retry-after: the pipeline falls back instead", () => {
    expect(retryDelayMs(new AiError("rate_limited", "x", 429, 30), () => 0)).toBeNull();
  });

  it("retries only rate limits and unavailability", () => {
    expect(isRetryable(new AiError("rate_limited", "x"))).toBe(true);
    expect(isRetryable(new AiError("unavailable", "x"))).toBe(true);
    for (const kind of ["refused", "unauthorized", "safety", "truncated", "invalid_output", "off"] as const) {
      expect(isRetryable(new AiError(kind, "x"))).toBe(false);
    }
  });
});
