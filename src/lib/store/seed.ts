import { studioMock, items, profiles, projectItems, projects, projectStages, techPacks } from "../mock";
import { seedCraftSources, seedResearchPlaces } from "../mock/research";
import * as toolkit from "../mock/toolkit";
import type { Tables } from "./tables";

// The store's first contents: the mock data the screens were built on (src/lib/mock). Bump
// SEED_VERSION whenever the tables' shape changes, and add the step that upgrades a store
// written at the version before (./migrations.ts): db.ts upgrades an older store in place
// and keeps the student's rows. Content-only changes to the mock data reach a store only
// through the /dev reset.
//
// 2 (M5): items.alt_text.
// 3 (N2–N6): the toolkit, Print Studio, AI log and research tables; items.credit, licence
//   and source_ref.

export const SEED_VERSION = 3;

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
    repeats: toolkit.repeats,
    colorways: toolkit.colorways,
    weave_drafts: toolkit.weaveDrafts,
    samples: toolkit.samples,
    craft_docs: toolkit.craftDocs,
    range_plans: toolkit.rangePlans,
    materials: toolkit.materials,
    fittings: toolkit.fittings,
    print_partners: toolkit.placeholderPartners(),
    print_exports: [],
    ai_actions: [],
    craft_sources: seedCraftSources(),
    research_places: seedResearchPlaces(),
    research_runs: [],
  });
}
