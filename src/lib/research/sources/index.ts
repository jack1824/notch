import type { ResearchPlan, Scope, SourceId } from "../types";
import { clevelandSource } from "./cleveland";
import { commonsSource } from "./commons";
import { crossrefSource } from "./crossref";
import { curatedSource } from "./curated";
import { europeanaSource, openverseSource, youtubeSource } from "./keyed";
import { linksSource } from "./links";
import { metSource } from "./met";
import { openLibrarySource } from "./openlibrary";
import { vamSource } from "./vam";
import { webSource } from "./web";
import { wikipediaSource } from "./wikipedia";
import { hasKeys, type Env, type SourceAdapter } from "./types";

// Every research source, in the order their progress lines show. OpenAlex is not here: it is
// off by the user's call (2026-10-03, it is paid), so papers come from Crossref, books from Open
// Library. The keyed sources (web search, YouTube, Europeana, Openverse) are skipped silently
// while their keys are missing.

export const SOURCES: readonly SourceAdapter[] = [
  curatedSource,
  vamSource,
  metSource,
  clevelandSource,
  wikipediaSource,
  commonsSource,
  openLibrarySource,
  crossrefSource,
  webSource,
  youtubeSource,
  europeanaSource,
  openverseSource,
  linksSource,
];

export function sourceById(id: SourceId): SourceAdapter | undefined {
  return SOURCES.find((source) => source.id === id);
}

/** The sources a plan and scope call for, with their keys set. Link-outs come last and always. */
export function sourcesFor(plan: ResearchPlan, scope: Scope, env: Env): SourceAdapter[] {
  return SOURCES.filter((source) => hasKeys(source, env) && source.wants(plan, scope));
}

export type { AdapterContext, Env, Found, FoundPassage, SourceAdapter } from "./types";
