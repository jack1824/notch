import { afterEach, describe, expect, it, vi } from "vitest";
import { demoPersonas, isDemoPersona } from "./demo";

describe("demo personas", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults to the seeded demo students", () => {
    vi.stubEnv("NOTCH_DEMO_PERSONAS", undefined);
    expect(demoPersonas()).toEqual(["aditirao", "kabirmenon"]);
  });

  it("reads NOTCH_DEMO_PERSONAS, trimmed, lowercased, deduplicated, dropping names that cannot be usernames", () => {
    vi.stubEnv("NOTCH_DEMO_PERSONAS", " Zoya_k , zoya_k,Aditi Rao,demo,ab ");
    expect(demoPersonas()).toEqual(["zoya_k"]);
  });

  it("is empty (no demo) when set to an empty list", () => {
    vi.stubEnv("NOTCH_DEMO_PERSONAS", "");
    expect(demoPersonas()).toEqual([]);
  });

  it("only accepts listed students", () => {
    vi.stubEnv("NOTCH_DEMO_PERSONAS", "aditirao");
    expect(isDemoPersona("aditirao")).toBe(true);
    expect(isDemoPersona("kabirmenon")).toBe(false);
    expect(isDemoPersona(null)).toBe(false);
    expect(isDemoPersona(undefined)).toBe(false);
  });
});
