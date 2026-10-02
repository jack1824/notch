import type { ProviderAdapter, ProviderId } from "../types";
import { geminiAdapter } from "./gemini";
import { groqAdapter, nvidiaAdapter } from "./openai-compat";

// The provider registry: one adapter per ProviderId, and the env var holding each key (server
// only, never NEXT_PUBLIC_). config.ts reads it to check keys and image support; run.ts calls
// the adapters. Text goes to Groq, images to Gemini (store:false); NVIDIA is for the
// developer's offline evals only and config.ts refuses it in production.

export const PROVIDER_IDS: readonly ProviderId[] = ["groq", "gemini", "nvidia"];

export const PROVIDERS: Readonly<Record<ProviderId, ProviderAdapter>> = {
  groq: groqAdapter,
  gemini: geminiAdapter,
  nvidia: nvidiaAdapter,
};

export const API_KEY_VARS: Readonly<Record<ProviderId, string>> = {
  groq: "GROQ_API_KEY",
  gemini: "GEMINI_API_KEY",
  nvidia: "NVIDIA_API_KEY",
};

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value);
}

export function getProvider(id: ProviderId): ProviderAdapter {
  return PROVIDERS[id];
}

export function providerSupportsImages(id: ProviderId): boolean {
  return PROVIDERS[id].supportsImages;
}
