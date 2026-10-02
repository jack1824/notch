import { describe, expect, it } from "vitest";
import { craftSourceSchema } from "../ai/sources/record";
import { canPublish, craftChecks } from "../crafts/checks";
import { findPlaceholders } from "../crafts/placeholders";
import { validateFitting } from "../fit/log";
import { validateMaterial } from "../materials/validate";
import { ID } from "../mock";
import { CURATED_CRAFT_SOURCES } from "../mock/research";
import { isPlaceholderPartner } from "../print/partners";
import { rangeChecks } from "../range/checks";
import { sanitizeLooks } from "../range/looks";
import { validateRepeatSpec } from "../repeat/size";
import { cleanSampleDraft, sampleIssues } from "../samples/draft";
import { draftProblems } from "../weave/draft";
import { craftSourceConflicts } from "./edits-research";
import { buildSeed } from "./seed";
import { STEP_3_TABLES } from "./tables";

// The seed's toolkit rows (src/lib/mock/toolkit.ts) and the shared research rows
// (src/lib/mock/research.ts), checked with the engines' own rules, so every tool opens on a
// row its engine accepts.

const t = buildSeed();
const KABIR = "00000000-0000-4000-8000-000000000102";

describe("the seed's toolkit rows", () => {
  it("has every step 3 table", () => {
    for (const name of STEP_3_TABLES) expect(Array.isArray(t[name]), name).toBe(true);
    expect(t.ai_actions).toEqual([]);
    expect(t.research_runs).toEqual([]);
    expect(t.print_exports).toEqual([]);
  });

  it("gives every item the research columns, empty", () => {
    for (const item of t.items) expect([item.credit, item.licence, item.source_ref]).toEqual([null, null, null]);
  });

  it("puts each row on its owner's own project, pointing only at that owner's items", () => {
    const owned = [
      ...t.repeats,
      ...t.colorways,
      ...t.weave_drafts,
      ...t.samples,
      ...t.craft_docs,
      ...t.range_plans,
      ...t.materials,
      ...t.fittings,
    ];
    expect(owned.length).toBeGreaterThan(10);
    for (const row of owned) {
      const project = t.projects.find((candidate) => candidate.id === row.project_id);
      expect(project?.owner_id, JSON.stringify(row).slice(0, 80)).toBe(row.owner_id);
    }
    const itemOf = (id: string | null, owner: string) => id === null || t.items.some((item) => item.id === id && item.owner_id === owner);
    for (const repeat of t.repeats) expect(itemOf(repeat.motif_item_id, repeat.owner_id)).toBe(true);
    for (const colorway of t.colorways) {
      expect(itemOf(colorway.source_item_id, colorway.owner_id)).toBe(true);
      expect(t.repeats.some((repeat) => repeat.id === colorway.repeat_id)).toBe(true);
    }
    for (const sample of t.samples) for (const id of sample.photo_item_ids) expect(itemOf(id, sample.owner_id)).toBe(true);
    for (const material of t.materials) expect(itemOf(material.swatch_item_id, material.owner_id)).toBe(true);
  });

  it("gives Aditi a repeat, a colorway, a weave draft, two samples and a craft study, and Kabir his range, materials and two fittings", () => {
    const of = (owner: string) => (rows: { owner_id: string }[]) => rows.filter((row) => row.owner_id === owner).length;
    const aditi = of(ID.aditi);
    const kabir = of(KABIR);
    expect([aditi(t.repeats), aditi(t.colorways), aditi(t.weave_drafts), aditi(t.samples), aditi(t.craft_docs)]).toEqual([1, 1, 1, 2, 1]);
    expect([kabir(t.range_plans), kabir(t.materials) > 2, kabir(t.fittings)]).toEqual([1, true, 2]);
  });

  it("keeps to the engines' rules", () => {
    for (const repeat of t.repeats) {
      expect(
        validateRepeatSpec({
          layout: repeat.layout,
          offsetXPct: repeat.offset_x_pct,
          offsetYPct: repeat.offset_y_pct,
          tileWidthCm: repeat.tile_w_cm,
          tileHeightCm: repeat.tile_h_cm,
          dpi: repeat.dpi,
        }),
      ).toEqual([]);
    }
    for (const draft of t.weave_drafts) expect(draftProblems(draft)).toEqual([]);
    for (const sample of t.samples) {
      expect(sampleIssues(sample)).toEqual([]);
      expect(cleanSampleDraft(sample)).toMatchObject({ technique: sample.technique, stage: sample.stage });
    }
    for (const material of t.materials) expect(validateMaterial(material)).toEqual([]);
    for (const fitting of t.fittings) {
      const plan = t.range_plans.find((candidate) => candidate.project_id === fitting.project_id);
      const others = t.fittings.filter((other) => other.id !== fitting.id);
      expect(validateFitting(fitting, others, plan?.looks.length ?? null)).toEqual([]);
    }
    for (const plan of t.range_plans) {
      expect(sanitizeLooks(plan.looks)).toEqual(plan.looks);
      expect(rangeChecks(plan.looks).length).toBeGreaterThan(0);
    }
  });

  it("links the range's fabrics to the materials of the same name, and has no sketches yet", () => {
    const plan = t.range_plans[0];
    const cells = plan.looks.flatMap((look) => Object.values(look.cells)).filter((cell) => cell !== null);
    expect(cells).toHaveLength(16);
    for (const cell of cells) {
      expect(cell.sketch_item_id).toBeNull();
      const material = t.materials.find((candidate) => candidate.name === cell.fabric);
      expect(cell.material_id).toBe(material?.id ?? null);
    }
    expect(cells.filter((cell) => cell.material_id !== null).length).toBeGreaterThan(10);
  });

  it("keeps the craft study's placeholders, so it cannot go public as it is", () => {
    const [study] = t.craft_docs;
    expect(findPlaceholders(study.motifs[0].meaning_as_told)).toEqual(["[as told by the artisan]"]);
    expect(study.artisans.every((artisan) => artisan.name === "[Artisan name]")).toBe(true);
    expect(study.artisans.map((artisan) => artisan.consent)).toEqual([true, true, false]);
    expect(canPublish(craftChecks(study))).toBe(false);
  });
});

describe("the shared research and print rows", () => {
  it("lists only the bracketed placeholder partners", () => {
    expect(t.print_partners).toHaveLength(4);
    for (const partner of t.print_partners) expect(isPlaceholderPartner(partner)).toBe(true);
  });

  it("seeds the live craft sources: 86 to quote and 3 link only, none held", () => {
    expect(CURATED_CRAFT_SOURCES).toHaveLength(100);
    expect(t.craft_sources).toHaveLength(89);
    expect(t.craft_sources.some((row) => row.status !== "live")).toBe(false);
    expect(t.craft_sources.some((row) => row.publisher.startsWith("D'source"))).toBe(false);
    const linkOnly = t.craft_sources.filter((row) => row.use === "link_only");
    expect(linkOnly.map((row) => row.publisher)).toEqual(Array(3).fill("Global InCH (Craft Revival Trust)"));
    // Their terms forbid storing the text: no passage, here or in the curated file.
    expect(linkOnly.every((row) => row.passage === null)).toBe(true);
    expect(CURATED_CRAFT_SOURCES.filter((row) => row.use === "link_only").every((row) => row.passage === null)).toBe(true);
    expect(new Set(t.craft_sources.map((row) => row.id)).size).toBe(89);
  });

  it("keeps every quotable row to the passage schema the assistant reads", () => {
    for (const row of t.craft_sources.filter((candidate) => candidate.use === "quote")) {
      const parsed = craftSourceSchema.safeParse(row);
      expect(parsed.success, row.id).toBe(true);
      expect(row.checked_on).toMatch(/^2026-10-0[23]$/);
    }
  });

  it("groups the six disagreements, and says what a side the store does not hold says", () => {
    const groups = new Set(CURATED_CRAFT_SOURCES.map((row) => row.conflict_group).filter((group) => group !== null));
    expect([...groups].sort()).toEqual([
      "chintz-origin",
      "kanchipuram-weaver-counts",
      "kandangi-material",
      "kovai-kora-gi-year",
      "maheshwar-weavers",
      "pochampally-antiquity",
    ]);
    // In the store, a group with one live row (its other side held, or a page not on the list)
    // carries a note saying what that side says; kanchipuram-weaver-counts waits for D'source.
    const conflicts = craftSourceConflicts(t.craft_sources);
    const sides = Object.fromEntries(conflicts.map((conflict) => [conflict.group, conflict.rows.length]));
    expect(sides).toEqual({ "chintz-origin": 3, "kandangi-material": 1, "kovai-kora-gi-year": 2, "maheshwar-weavers": 2, "pochampally-antiquity": 1 });
    for (const conflict of conflicts) {
      if (conflict.rows.length < 2) {
        expect(conflict.oneSided, conflict.group).toBe(true);
        expect(conflict.notes.join(" "), conflict.group).toMatch(/D'source/);
      }
    }
    // Released, the D'source rows complete their groups.
    const released = CURATED_CRAFT_SOURCES.map((row) => ({ ...row, status: "live" as const }));
    const all = Object.fromEntries(craftSourceConflicts(released).map((conflict) => [conflict.group, conflict.rows.length]));
    expect(all).toMatchObject({ "kanchipuram-weaver-counts": 2, "kandangi-material": 2 });
  });

  it("holds places with a cited page and a checked date only", () => {
    expect(t.research_places.map((place) => place.id)).toEqual([
      "dakshinachitra",
      "kalakshetra-craft-centre",
      "weavers-service-centre-chennai",
      "handloom-design-resource-centre-kancheepuram",
      "calico-museum",
    ]);
    for (const place of t.research_places) {
      expect(place.source_url).toMatch(/^https:\/\//);
      expect(place.checked_on).toMatch(/^2026-10-0[23]$/);
      expect(place.what_is_there.length).toBeGreaterThan(20);
      expect(place.what_is_there).not.toMatch(/NIFT/);
    }
    expect(t.research_places.filter((place) => place.city === "Chennai")).toHaveLength(3);
  });
});
