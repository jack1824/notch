import { studioMock, items, profiles, projectItems, projects, projectStages, techPacks } from "../mock";
import { sampleEvents } from "../mock/events";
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
// 4 (round 3): fittings.measured.
// 5 (round 3): events.stage_ms, items.cutout_path, ai_actions.tokens_in_raw,
//   print_exports.source_kind, craft_docs.added_to_portfolio, colorways.name, samples.title,
//   project_stages.assistant_notes; the demo assets 701 and 702 gone; sample visits.

export const SEED_VERSION = 5;

/**
 * The store's first contents. The prototype students' sample visits (src/lib/mock/events.ts)
 * are dated in the 26 weeks before `now`.
 */
export function buildSeed(now: Date = new Date()): Tables {
  const tables: Tables = structuredClone({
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
  tables.events = sampleEvents(tables, now);
  return tables;
}
