import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dataDir } from "./data-dir";

describe("dataDir", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function env(values: Record<string, string | undefined>) {
    for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
  }

  it("uses NOTCH_DATA_DIR first, even on Vercel", () => {
    env({ NOTCH_DATA_DIR: "/somewhere/store", VERCEL: "1", VERCEL_ENV: "production" });
    expect(dataDir()).toBe(path.resolve("/somewhere/store"));
  });

  it("uses the temporary folder on a Vercel deployment (production or preview)", () => {
    env({ NOTCH_DATA_DIR: undefined, VERCEL: "1", VERCEL_ENV: "production" });
    expect(dataDir()).toBe(path.join(os.tmpdir(), "notch-data"));
    env({ VERCEL_ENV: "preview" });
    expect(dataDir()).toBe(path.join(os.tmpdir(), "notch-data"));
  });

  it("keeps the local .data folder when `vercel env pull` set VERCEL with VERCEL_ENV=development", () => {
    env({ NOTCH_DATA_DIR: undefined, VERCEL: "1", VERCEL_ENV: "development" });
    expect(dataDir()).toBe(path.join(process.cwd(), ".data"));
  });

  it("keeps the local .data folder off Vercel", () => {
    env({ NOTCH_DATA_DIR: undefined, VERCEL: undefined, VERCEL_ENV: undefined });
    expect(dataDir()).toBe(path.join(process.cwd(), ".data"));
  });
});
