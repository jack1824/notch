import "server-only";
import { API_KEY_VARS, isProviderId, PROVIDER_IDS, providerSupportsImages } from "./providers";
import { isUsableApiKey } from "./retry";
import { AiError, type CapabilityId, type ModelRoute, type ProviderId } from "./types";

// The assistant's configuration, read from an env object passed in (process.env in the routes,
// a plain object in tests), never from code: docs/BRANCH_AI_PLAN.md §7.2 and the provider
// decision of 2026-10-02 (text on Groq, images on Gemini; accounts are 18+; free keys for the
// prototype, paid tiers before real students' unpublished work; NVIDIA for dev evals only).
//
//   AI_ENABLED               "true" turns the assistant on; unset or "false" is the kill switch
//   GROQ_API_KEY, GEMINI_API_KEY, NVIDIA_API_KEY (NVIDIA: development only)
//   AI_MODEL_TEXT            text work                         e.g. groq:<model id>
//   AI_MODEL_FAST            short calls (mock-jury feedback);  unset: AI_MODEL_TEXT
//   AI_MODEL_VISION          reading pictures;                  unset: pictures are off
//   AI_MODEL_VISION_STRONG   range_critic, technical_checker;   unset: AI_MODEL_VISION
//   AI_MODEL_FALLBACK_TEXT   when the text model is down;       unset or "none": no fallback
//   AI_MODEL_<CAPABILITY>    optional, e.g. AI_MODEL_WRITING: that capability's model
//   AI_FALLBACK_<CAPABILITY> optional, e.g. AI_FALLBACK_MOCK_JURY ("none" for no fallback)
//   AI_MONTHLY_FREE_ACTIONS (100), AI_RATE_PER_MINUTE (6), AI_CACHE_DAYS (7),
//   AI_TIMEOUT_MS (45000, the whole action's budget), AI_MAX_IMAGES_PER_CALL (50)
//
// Models are "provider:model", split at the FIRST colon (Groq ids contain "/"; a model id may
// contain more colons). Each misconfiguration is one clear sentence naming its variable, and no
// message ever repeats a value (a key pasted into the wrong variable must not reach a log). A bad
// AI_ENABLED or limit turns the whole assistant off; a bad model variable turns off only the
// capabilities that would use it (AI_MODEL_VISION or AI_MODEL_VISION_STRONG on a provider that
// cannot read pictures is one). A key with spaces or line breaks counts as not set.
//
// Provider nvidia is refused unless NODE_ENV is development or test (trimmed, any case) and
// VERCEL_ENV is not production or preview: fail closed, since its trial terms forbid production
// use and allow NVIDIA to train on what it is sent. An eval script run with plain node sets
// NODE_ENV=development.

export type Env = Readonly<Record<string, string | undefined>>;

export type ModelSlot = "text" | "fast" | "vision" | "vision_strong";
export type TextSlot = "text" | "fast";

export const SLOT_VARS: Readonly<Record<ModelSlot, string>> = {
  text: "AI_MODEL_TEXT",
  fast: "AI_MODEL_FAST",
  vision: "AI_MODEL_VISION",
  vision_strong: "AI_MODEL_VISION_STRONG",
};
export const FALLBACK_TEXT_VAR = "AI_MODEL_FALLBACK_TEXT";

/** Which slot serves a capability: for text-only requests, and for requests with pictures. */
export const CAPABILITY_SLOTS: Readonly<Record<CapabilityId, { text: TextSlot; images: "vision" | "vision_strong" }>> = {
  brief_decoder: { text: "text", images: "vision" },
  research_partner: { text: "text", images: "vision" },
  provocations: { text: "text", images: "vision" },
  range_critic: { text: "text", images: "vision_strong" },
  technical_checker: { text: "text", images: "vision_strong" },
  writing: { text: "text", images: "vision" },
  mock_jury: { text: "text", images: "vision" },
  palette_suggestions: { text: "text", images: "vision" },
};

/** Every capability, from the table above (so a new CapabilityId cannot be left out). */
export const CAPABILITY_IDS = Object.keys(CAPABILITY_SLOTS) as CapabilityId[];

// When a slot's own variable is unset, the slot it borrows from.
const SLOT_DEFAULTS: Partial<Record<ModelSlot, ModelSlot>> = { fast: "text", vision_strong: "vision" };

// The default fallback of each slot (judge.md §1): text to AI_MODEL_FALLBACK_TEXT, short calls to
// the full text model, strong vision to the lighter vision model; plain vision has none (image
// modes degrade to text-only in the capability instead, never to Groq's preview vision model).
const SLOT_FALLBACK_VARS: Readonly<Record<ModelSlot, string | null>> = {
  text: FALLBACK_TEXT_VAR,
  fast: SLOT_VARS.text,
  vision: null,
  vision_strong: SLOT_VARS.vision,
};

export interface AiLimits {
  monthlyFreeActions: number;
  ratePerMinute: number;
  cacheDays: number;
  /** The whole action's budget: retries, a fallback and a repair all share it. */
  timeoutMs: number;
  maxImagesPerCall: number;
}

export const DEFAULT_LIMITS: Readonly<AiLimits> = {
  monthlyFreeActions: 100,
  ratePerMinute: 6,
  cacheDays: 7,
  timeoutMs: 45_000,
  maxImagesPerCall: 50,
};

const LIMIT_VARS: Readonly<Record<keyof AiLimits, { name: string; min: number; max: number }>> = {
  monthlyFreeActions: { name: "AI_MONTHLY_FREE_ACTIONS", min: 0, max: 100_000 },
  ratePerMinute: { name: "AI_RATE_PER_MINUTE", min: 1, max: 1_000 },
  cacheDays: { name: "AI_CACHE_DAYS", min: 0, max: 365 },
  timeoutMs: { name: "AI_TIMEOUT_MS", min: 5_000, max: 300_000 },
  maxImagesPerCall: { name: "AI_MAX_IMAGES_PER_CALL", min: 0, max: 3_600 },
};

export interface ConfigProblem {
  variable: string;
  message: string;
  /** off: the whole assistant is off; route: only routes using this variable; warning: nothing breaks. */
  severity: "off" | "route" | "warning";
}

export interface AiConfig {
  /** AI_ENABLED is "true" (or 1, yes, on). */
  enabled: boolean;
  /** Anything but a development or test environment (fail closed): nvidia is refused. */
  production: boolean;
  limits: AiLimits;
  keys: Readonly<Record<ProviderId, string | null>>;
  /** Every valid model variable that is set, by name; null means explicitly "none". */
  models: ReadonlyMap<string, ModelRoute | null>;
  problems: readonly ConfigProblem[];
}

const ENABLED = new Set(["true", "1", "yes", "on"]);
const DISABLED = new Set(["false", "0", "no", "off", ""]);

function capabilityVarSuffix(id: CapabilityId): string {
  return id.toUpperCase();
}

const KNOWN_MODEL_VARS = new Set([...Object.values(SLOT_VARS), FALLBACK_TEXT_VAR]);
const MODEL_VAR = /^AI_(MODEL|FALLBACK)_[A-Z0-9_]+$/;

function isFallbackVar(name: string): boolean {
  return name === FALLBACK_TEXT_VAR || name.startsWith("AI_FALLBACK_");
}

/** "groq:openai/x" → { provider: "groq", model: "openai/x" }, split at the first colon. */
export function parseModelRoute(value: string, variable = "model"): ModelRoute {
  const trimmed = value.trim();
  const colon = trimmed.indexOf(":");
  if (colon <= 0 || colon === trimmed.length - 1) {
    // The value itself is never echoed: a key pasted into the wrong variable must not reach a log.
    throw new Error(`${variable} must be written provider:model, for example groq:<model id from the provider's models page>.`);
  }
  const provider = trimmed.slice(0, colon).trim().toLowerCase();
  const model = trimmed.slice(colon + 1).trim();
  if (!isProviderId(provider)) {
    const shown = /^[a-z0-9_-]{1,20}$/.test(provider) ? `"${provider}"` : "an unknown provider";
    throw new Error(`${variable} names ${shown}; use one of ${PROVIDER_IDS.join(", ")}.`);
  }
  if (!model || /\s/.test(model)) {
    throw new Error(`${variable} has an empty or malformed model id after "${provider}:".`);
  }
  return { provider, model };
}

export function routeToString(route: ModelRoute): string {
  return `${route.provider}:${route.model}`;
}

const DEVELOPMENT = new Set(["development", "test"]);
const HOSTED = new Set(["production", "preview"]);

/** Whether this env must be treated as production: anything but development or test. */
export function isProductionEnv(env: Env): boolean {
  const node = (env.NODE_ENV ?? "").trim().toLowerCase();
  const vercel = (env.VERCEL_ENV ?? "").trim().toLowerCase();
  return !DEVELOPMENT.has(node) || HOSTED.has(vercel);
}

const VISION_SLOT_VARS = new Set([SLOT_VARS.vision, SLOT_VARS.vision_strong]);

/** Reads the assistant's configuration from an env object. Never throws: problems are listed. */
export function readAiConfig(env: Env): AiConfig {
  const problems: ConfigProblem[] = [];
  const production = isProductionEnv(env);

  const rawEnabled = (env.AI_ENABLED ?? "").trim().toLowerCase();
  let enabled = ENABLED.has(rawEnabled);
  if (!enabled && !DISABLED.has(rawEnabled)) {
    problems.push({ variable: "AI_ENABLED", message: 'AI_ENABLED must be "true" or "false".', severity: "off" });
    enabled = false;
  }

  const limits = { ...DEFAULT_LIMITS };
  for (const [key, spec] of Object.entries(LIMIT_VARS) as [keyof AiLimits, (typeof LIMIT_VARS)[keyof AiLimits]][]) {
    const raw = env[spec.name]?.trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n < spec.min || n > spec.max) {
      problems.push({
        variable: spec.name,
        message: `${spec.name} must be a whole number from ${spec.min} to ${spec.max}.`,
        severity: "off",
      });
      continue;
    }
    limits[key] = n;
  }

  const keys = {} as Record<ProviderId, string | null>;
  const badKeys = new Set<ProviderId>();
  for (const id of PROVIDER_IDS) {
    const raw = env[API_KEY_VARS[id]]?.trim() || null;
    keys[id] = raw;
    if (raw && !isUsableApiKey(raw)) {
      // Node's fetch would quote the whole header, key included, in its error: never send it.
      problems.push({
        variable: API_KEY_VARS[id],
        message: `${API_KEY_VARS[id]} has spaces, line breaks or other characters an API key cannot have; paste it again.`,
        severity: "route",
      });
      keys[id] = null;
      badKeys.add(id);
    }
  }
  if (production && keys.nvidia) {
    problems.push({
      variable: API_KEY_VARS.nvidia,
      message: `${API_KEY_VARS.nvidia} is set in production; NVIDIA's trial is for development evals on made-up data only. Remove it.`,
      severity: "warning",
    });
  }

  const capabilityVars = new Set(CAPABILITY_IDS.flatMap((id) => [`AI_MODEL_${capabilityVarSuffix(id)}`, `AI_FALLBACK_${capabilityVarSuffix(id)}`]));
  const models = new Map<string, ModelRoute | null>();
  for (const [name, rawValue] of Object.entries(env)) {
    if (!MODEL_VAR.test(name)) continue;
    if (!KNOWN_MODEL_VARS.has(name) && !capabilityVars.has(name)) {
      problems.push({
        variable: name,
        message: `${name} is not a model variable Notch reads; capabilities are ${CAPABILITY_IDS.join(", ")}.`,
        severity: "warning",
      });
      continue;
    }
    const value = rawValue?.trim() ?? "";
    if (!value) continue;
    if (isFallbackVar(name) && value.toLowerCase() === "none") {
      models.set(name, null);
      continue;
    }
    let route: ModelRoute;
    try {
      route = parseModelRoute(value, name);
    } catch (error) {
      problems.push({ variable: name, message: (error as Error).message, severity: "route" });
      continue;
    }
    if (route.provider === "nvidia" && production) {
      problems.push({
        variable: name,
        message: `${name} uses nvidia, which is refused in production: NVIDIA's trial terms forbid production use and student data.`,
        severity: "route",
      });
      continue;
    }
    if (VISION_SLOT_VARS.has(name) && !providerSupportsImages(route.provider)) {
      problems.push({
        variable: name,
        message: `${name} uses ${route.provider}, which cannot read pictures; use a provider that can, such as gemini.`,
        severity: "route",
      });
      continue;
    }
    if (!keys[route.provider]) {
      const key = API_KEY_VARS[route.provider];
      problems.push({
        variable: name,
        message: `${name} uses ${route.provider}, but ${key} is ${badKeys.has(route.provider) ? "not a usable key" : "not set"}.`,
        severity: "route",
      });
      continue;
    }
    models.set(name, route);
  }

  return { enabled, production, limits, keys, models, problems };
}

/** Whether the assistant is on at all, and if not, why (for logs; the UI says it is off). */
export function aiStatus(config: AiConfig): { on: true } | { on: false; reason: string } {
  const fatal = config.problems.find((p) => p.severity === "off");
  if (fatal) return { on: false, reason: fatal.message };
  if (!config.enabled) return { on: false, reason: "The assistant is off: AI_ENABLED is not true." };
  if (![...config.models.values()].some((route) => route !== null)) {
    // Name what is wrong with the models that are set (a missing key, a bad value) before
    // suggesting a variable that may already be set.
    const route = config.problems.find((p) => p.severity === "route");
    return { on: false, reason: `The assistant is off: ${route ? route.message : `no model is configured (set ${SLOT_VARS.text}).`}` };
  }
  return { on: true };
}

export interface RoutePlan {
  primary: ModelRoute;
  /** null when there is none, it is the primary itself, or it cannot serve this request. */
  fallback: ModelRoute | null;
  primaryVar: string;
  fallbackVar: string | null;
}

export interface RouteNeeds {
  /** The request carries pictures. */
  images: boolean;
  /** Ask for the fast slot (mock-jury feedback); ignored for requests with pictures. */
  slot?: TextSlot;
}

function problemFor(config: AiConfig, variable: string): ConfigProblem | undefined {
  return config.problems.find((p) => p.variable === variable && p.severity !== "warning");
}

/**
 * The model, and the fallback, for one request. Throws AiError("off") with the reason when the
 * assistant is off or the capability has no usable model (for pictures: no vision model).
 */
export function routeFor(
  config: AiConfig,
  capability: CapabilityId,
  needs: RouteNeeds,
  supportsImages: (provider: ProviderId) => boolean = providerSupportsImages,
): RoutePlan {
  const status = aiStatus(config);
  if (!status.on) throw new AiError("off", status.reason);

  const slots = CAPABILITY_SLOTS[capability];
  const slot: ModelSlot = needs.images ? slots.images : (needs.slot ?? slots.text);
  const usable = (route: ModelRoute) => !needs.images || supportsImages(route.provider);
  const suffix = capabilityVarSuffix(capability);

  // Primary: the capability's own variable (only for its default slot, and only if it can read
  // the pictures this request has), else the slot's variable, else the slot it borrows from.
  let primaryVar: string | null = null;
  const overrideVar = `AI_MODEL_${suffix}`;
  const override = config.models.get(overrideVar);
  const overrideProblem = problemFor(config, overrideVar);
  const defaultSlot = needs.images || !needs.slot || needs.slot === slots.text;
  if (defaultSlot && overrideProblem) throw new AiError("off", overrideProblem.message);
  if (defaultSlot && override && usable(override)) primaryVar = overrideVar;

  if (!primaryVar) {
    let current: ModelSlot | undefined = slot;
    while (current && !primaryVar) {
      const variable = SLOT_VARS[current];
      const problem = problemFor(config, variable);
      if (problem) throw new AiError("off", problem.message);
      if (config.models.get(variable)) primaryVar = variable;
      else current = SLOT_DEFAULTS[current];
    }
  }
  if (!primaryVar) {
    const what = needs.images ? `${capability} cannot read pictures` : `${capability} has no model`;
    throw new AiError("off", `${what}: ${SLOT_VARS[slot]} is not set.`);
  }
  const primary = config.models.get(primaryVar) as ModelRoute;
  if (!usable(primary)) {
    throw new AiError("off", `${primaryVar} uses ${primary.provider}, which cannot read pictures, so ${capability} cannot read them.`);
  }

  // Fallback: the capability's own variable if set (and usable here), else the slot's default.
  let fallbackVar: string | null = null;
  const ownFallbackVar = `AI_FALLBACK_${suffix}`;
  if (config.models.has(ownFallbackVar) && !problemFor(config, ownFallbackVar)) {
    const own = config.models.get(ownFallbackVar);
    if (own === null) fallbackVar = null;
    else if (own && usable(own)) fallbackVar = ownFallbackVar;
    else fallbackVar = SLOT_FALLBACK_VARS[slot];
  } else {
    fallbackVar = SLOT_FALLBACK_VARS[slot];
  }
  let fallback = fallbackVar ? (config.models.get(fallbackVar) ?? null) : null;
  if (fallback && (!usable(fallback) || routeToString(fallback) === routeToString(primary))) fallback = null;
  if (!fallback) fallbackVar = null;

  return { primary, fallback, primaryVar, fallbackVar };
}

/** Whether a capability can read pictures with this configuration (else use its text-only mode). */
export function visionAvailable(config: AiConfig, capability: CapabilityId): boolean {
  try {
    routeFor(config, capability, { images: true });
    return true;
  } catch {
    return false;
  }
}

/** Every problem in an env, for a deploy-time check. Empty means the configuration is clean. */
export function checkAiConfig(env: Env): readonly ConfigProblem[] {
  return readAiConfig(env).problems;
}
