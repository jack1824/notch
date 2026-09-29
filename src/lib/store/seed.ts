import { studioMock, items, profiles, projectItems, projects, projectStages, techPacks } from "../mock";
import type { Tables } from "./tables";

// The store's first contents: the mock data the screens were built on (src/lib/mock). Bump
// SEED_VERSION whenever the seed's shape or content changes; a store built from an older
// version is then rebuilt from this one (the prototype has no migrations until Supabase).

export const SEED_VERSION = 1;

export function buildSeed(): Tables {
  return structuredClone({
    profiles,
    projects,
    project_stages: projectStages,
    items,
    project_items: projectItems,
    tech_packs: techPacks,
    generated_assets: studioMock.generatedAssets,
    events: [],
    calendar_entries: studioMock.calendarEntries,
  });
}
