import type * as z from "zod";

// The contract between the AI studio assistant's parts (docs/BRANCH_AI_PLAN.md §7): the
// provider adapters (./providers), the pipeline (./run.ts) and the capabilities
// (./capabilities). Providers are called over REST with fetch from server routes only; which
// provider and model serve a capability comes from env vars (./config.ts), never from code.
// Text runs on Groq, images on Gemini (paid tier, store:false) once the age policy allows it.

export type ProviderId = "groq" | "gemini" | "nvidia";

/** A model as configured: "groq:openai/gpt-oss-120b" parses to { provider, model }. */
export interface ModelRoute {
  provider: ProviderId;
  model: string;
}

export type CapabilityId =
  | "brief_decoder"
  | "research_partner"
  | "provocations"
  | "range_critic"
  | "technical_checker"
  | "writing"
  | "mock_jury"
  | "palette_suggestions";

/**
 * Capabilities that are chores (docs/BRANCH_AI_PLAN.md §7.2: palette suggestions, tagging,
 * reference organizing): run like any capability, logged in ai_actions as "chore".
 */
export const CHORE_CAPABILITIES = ["palette_suggestions"] as const satisfies readonly CapabilityId[];

/** What ai_actions records: a capability, or "chore" for a chore. */
export type LoggedCapability = Exclude<CapabilityId, (typeof CHORE_CAPABILITIES)[number]> | "chore";

/** The capability as ai_actions records it. */
export function loggedCapability(id: CapabilityId): LoggedCapability {
  return (CHORE_CAPABILITIES as readonly CapabilityId[]).includes(id) ? "chore" : (id as LoggedCapability);
}

/** One piece of what the model is shown, in order: the project context first, the question last. */
export type Part =
  | { kind: "text"; text: string }
  /** A picture, already downscaled and stripped of metadata; never sent to a text-only route. */
  | { kind: "image"; mime: "image/jpeg" | "image/png" | "image/webp"; base64: string; detail: "low" | "medium" | "high"; itemId: string };

export type Reasoning = "low" | "medium" | "high";

/** What the pipeline asks a provider for: one structured answer. */
export interface AiRequest {
  route: ModelRoute;
  /** The principles and the capability's instructions; a stable prefix, so providers can cache it. */
  system: string;
  parts: Part[];
  schemaName: string;
  /** The full output schema; each adapter derives its own wire schema from it. */
  schema: z.ZodType;
  reasoning: Reasoning;
  maxOutputTokens: number;
  temperature: number;
  signal: AbortSignal;
}

export interface Usage {
  input: number;
  output: number;
  /** Reasoning or thinking tokens, billed as output by both providers. */
  reasoning: number;
  cached: number;
  /**
   * Gemini only: `raw_prompt_token`, the prompt the model actually read (system instruction,
   * response schema and input), which can be well above total_input_tokens (spike 2026-10-03:
   * 3,241 against 1,801). Left out when the provider does not report it.
   */
  rawInput?: number;
}

export interface AiResponse {
  /** The raw JSON text the model returned. */
  text: string;
  usage: Usage;
  finish: "stop" | "length" | "safety" | "other";
  route: ModelRoute;
  latencyMs: number;
}

/** Why a provider call failed, as the pipeline needs to know it (retry, fall back, or stop). */
export type AiErrorKind =
  | "rate_limited" // 429, or Groq 498 capacity: retry once, then fall back
  | "unavailable" // 5xx or a timeout: retry once, then fall back
  | "refused" // 400: the request is wrong; never retry
  | "unauthorized" // 401 or 403: a key problem; never retry
  | "safety" // the provider blocked the content
  | "truncated" // finish "length": the answer was cut off
  | "invalid_output" // not JSON, or not the schema, after the one repair
  | "off"; // AI_ENABLED is false, or no key or model is configured

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
    readonly status: number | null = null,
    /** Seconds the provider asked to wait (retry-after), if any. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "AiError";
  }
}

/** One provider's adapter: turns an AiRequest into its REST call and its answer back. */
export interface ProviderAdapter {
  id: ProviderId;
  supportsImages: boolean;
  call(request: AiRequest, apiKey: string, fetchImpl?: typeof fetch): Promise<AiResponse>;
}

/** What a capability can see of the student and the project (built from the store by the route). */
export interface StudentContext {
  studentId: string;
  discipline: string;
  /** "Asia/Kolkata" calendar dates are computed by code, never by the model. */
  today: string;
  project: {
    id: string;
    title: string;
    description: string;
    stage: string | null;
    juryDate: string | null;
  } | null;
  /** The student's own references, as data (never instructions): title, note, tags, palette names. */
  items: { id: string; title: string | null; note: string | null; tags: string[]; palette: string[]; source: string | null }[];
  /** Retrieved source passages for sourced answers: the model may cite only these ids. */
  passages: { id: string; title: string; url: string; publisher: string; text: string }[];
  /**
   * The student's own pictures a vision capability may read (range_critic's sketches,
   * technical_checker's flats), read from her stored files by the route and stripped of
   * metadata (src/lib/ai-server/pictures.ts). Left out, or [], for text mode: build() then
   * sends no image part and the request goes to the text model.
   */
  pictures?: ContextPicture[];
}

/** A picture in the context: one of the student's items, ready to send. */
export interface ContextPicture {
  itemId: string;
  mime: "image/jpeg" | "image/png" | "image/webp";
  base64: string;
}

export interface CapabilityNeeds {
  vision: boolean;
  maxImages: number;
}

/** A capability: its input and output contracts, how to ask, how to check and finish the answer. */
export interface CapabilityDef<I, O> {
  id: CapabilityId;
  /** Part of the cache key; bump when the prompt or schema changes. */
  promptVersion: number;
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  needs: CapabilityNeeds;
  reasoning: Reasoning;
  maxOutputTokens: number;
  temperature: number;
  /** The capability's instructions (after the principles) and the parts to send. */
  build(input: I, ctx: StudentContext): { instructions: string; parts: Part[] };
  /** Semantic checks the schema cannot express (quotes must be real, ids must exist); each string is one issue for the repair call. */
  check(output: O, input: I, ctx: StudentContext): string[];
  /** Fills in what code decides (dates from week offsets, sources from passage ids, order). */
  finish(output: O, input: I, ctx: StudentContext): O;
  /** The one-line ai_actions summary, written by code: "Brief decoded", "Mock jury, 12 questions". */
  summary(output: O, input: I): string;
  /**
   * Whether a finished answer uses one of the month's actions (when the run counts at all).
   * Left out, it does. A research answer with no sourced claim does not: it says only that no
   * reliable source was found.
   */
  counts?(output: O, input: I): boolean;
}
