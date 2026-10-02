import { describe, expect, it } from "vitest";
import { memoryBudget, memoryCache } from "../cache";
import { DEFAULT_CONTACT } from "../http";
import { codePlan } from "../plan";
import { clevelandSource } from "./cleveland";
import { commonsSource } from "./commons";
import { crossrefSource } from "./crossref";
import { metSource } from "./met";
import { openLibrarySource } from "./openlibrary";
import { vamSource } from "./vam";
import { wikipediaSource } from "./wikipedia";
import type { SourceAdapter } from "./types";

// Opt-in contract tests against the live APIs (the research judge report §10): one known query
// per keyless source, to catch a change like the Met retiring its v1 search on 2026-10-01. Off by
// default (no network in the test suite); run with RESEARCH_LIVE_TESTS=1. Politely: one query
// each, with Notch's contact in the User-Agent.

const LIVE = process.env.RESEARCH_LIVE_TESTS === "1";

const CASES: [SourceAdapter, string][] = [
  [vamSource, "ajrakh"],
  [metSource, "kalamkari"],
  [clevelandSource, "chintz"],
  [wikipediaSource, "Toda embroidery"],
  [commonsSource, "Athangudi tiles"],
  [openLibrarySource, "zero waste fashion design"],
  [crossrefSource, "zero waste pattern cutting"],
];

describe.skipIf(!LIVE)("live source contracts", () => {
  for (const [source, question] of CASES) {
    it(`${source.label} still answers "${question}" with cards`, async () => {
      const plan = codePlan(question, "all");
      const found = await source.search({
        http: { fetch, now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), cache: memoryCache(), budget: memoryBudget(), contact: DEFAULT_CONTACT },
        env: {},
        signal: AbortSignal.timeout(15_000),
        now: Date.now(),
        plan,
        scope: "all",
        question,
        craftSources: [],
        limit: 12,
      });
      expect(found.length).toBeGreaterThan(0);
      for (const entry of found) expect(entry.draft.pageUrl).toMatch(/^https:\/\//);
    }, 20_000);
  }
});
