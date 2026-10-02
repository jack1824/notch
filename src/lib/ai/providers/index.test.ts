import { describe, expect, it } from "vitest";
import { API_KEY_VARS, getProvider, isProviderId, PROVIDER_IDS, PROVIDERS, providerSupportsImages } from "./index";

describe("provider registry", () => {
  it("has one adapter per provider, each with its own id", () => {
    expect([...PROVIDER_IDS].sort()).toEqual(Object.keys(PROVIDERS).sort());
    for (const id of PROVIDER_IDS) expect(getProvider(id).id).toBe(id);
  });

  it("sends images to Gemini (and NVIDIA for dev evals), never to Groq", () => {
    expect(providerSupportsImages("groq")).toBe(false);
    expect(providerSupportsImages("gemini")).toBe(true);
    expect(providerSupportsImages("nvidia")).toBe(true);
  });

  it("names each provider's key variable, never a public one", () => {
    expect(API_KEY_VARS).toEqual({ groq: "GROQ_API_KEY", gemini: "GEMINI_API_KEY", nvidia: "NVIDIA_API_KEY" });
    for (const name of Object.values(API_KEY_VARS)) expect(name.startsWith("NEXT_PUBLIC_")).toBe(false);
  });

  it("recognises provider ids", () => {
    expect(isProviderId("groq")).toBe(true);
    expect(isProviderId("openai")).toBe(false);
  });
});
