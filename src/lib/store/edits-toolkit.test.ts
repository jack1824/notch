import { beforeEach, describe, expect, it } from "vitest";
import { studentOf } from "../data/studio";
import { ID } from "../mock";
import type { PreflightCheck } from "../preflight/types";
import { removeLook } from "../range/looks";
import { newSampleDraft } from "../samples/draft";
import type { Profile } from "../types";
import { presetDraft } from "../weave/presets";
import { EditError, type EditContext } from "./edits";
import {
  createColorway,
  createCraftDoc,
  createFitting,
  createMaterial,
  createRepeat,
  createSample,
  createWeaveDraft,
  deleteColorway,
  deleteCraftDoc,
  deleteFitting,
  deleteMaterial,
  deleteRepeat,
  deleteSample,
  deleteWeaveDraft,
  recordPrintExport,
  saveRangePlan,
  sendPrintExport,
  setArtisanConsent,
  setFitMeasured,
  updateColorway,
  updateCraftDoc,
  updateFitting,
  updateMaterial,
  updateRepeat,
  updateSample,
  updateWeaveDraft,
  type RepeatInput,
} from "./edits-toolkit";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// The toolkit's edits on a fresh copy of the seed: each keeps its engine's rules, touches only
// the student's own rows, projects and items, and says what is wrong in a sentence.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `new-${++ids}` };
const T = ID.toolkit;
const INDIGO = "00000000-0000-4000-8000-000000000207";
const KORA = "00000000-0000-4000-8000-000000000205";

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

const error = (run: () => unknown): string => {
  try {
    run();
  } catch (caught) {
    if (caught instanceof EditError) return caught.message;
    throw caught;
  }
  throw new Error("Expected an EditError");
};

const pass = (id: PreflightCheck["id"], status: PreflightCheck["status"] = "pass"): PreflightCheck => ({
  id,
  status,
  title: id,
  message: `${id} checked.`,
  detail: {},
});

// ---------------------------------------------------------------------------------------

describe("repeats", () => {
  const input = (): RepeatInput => ({
    project_id: ID.project.kolam,
    motif_item_id: ID.item.kolamThreshold,
    layout: "brick",
    tile_w_cm: 32,
    tile_h_cm: 32,
    settings: { scale: 100, rotation: 0, spacing: 0, background: "#efe9da" },
  });

  it("creates a repeat on the student's project, with the defaults and the project touched", () => {
    const repeat = createRepeat(t, aditi, input(), ctx);
    expect(repeat).toMatchObject({
      owner_id: aditi.id,
      project_id: ID.project.kolam,
      offset_x_pct: 0,
      offset_y_pct: 0,
      dpi: 300,
      output_item_id: null,
      preflight: null,
      created_at: ctx.now,
    });
    expect(repeat.settings.background).toBe("#EFE9DA");
    expect(t.repeats).toContain(repeat);
    expect(t.projects.find((project) => project.id === ID.project.kolam)?.updated_at).toBe(ctx.now);
  });

  it("keeps the engine's rules and the student's own things", () => {
    expect(error(() => createRepeat(t, aditi, { ...input(), tile_w_cm: 0 }, ctx))).toBe("Enter a tile width above 0 cm.");
    expect(error(() => createRepeat(t, aditi, { ...input(), dpi: 300.5 }, ctx))).toMatch(/whole number/);
    expect(error(() => createRepeat(t, aditi, { ...input(), layout: "custom", offset_x_pct: 20, offset_y_pct: 30 }, ctx))).toBe(
      "Use a drop or a step, not both. Set one of them to 0%.",
    );
    expect(error(() => createRepeat(t, aditi, { ...input(), layout: "diagonal" as never }, ctx))).toBe("Choose a layout for the repeat.");
    expect(error(() => createRepeat(t, aditi, { ...input(), tile_h_cm: 900 }, ctx))).toMatch(/500 cm/);
    expect(error(() => createRepeat(t, aditi, { ...input(), settings: { ...input().settings, background: "red" } }, ctx))).toBe(
      "Choose a background color.",
    );
    expect(error(() => createRepeat(t, aditi, { ...input(), motif_item_id: ID.item.bagruNote }, ctx))).toBe("Choose a picture for the motif.");
    expect(error(() => createRepeat(t, kabir, input(), ctx))).toBe("That project is not in your Studio.");
    expect(error(() => createRepeat(t, aditi, { ...input(), motif_item_id: ID.item.workwearBoard }, ctx))).toBe(
      "That item is not in your Swatchbook.",
    );
    expect(t.repeats).toHaveLength(1);
  });

  it("updates settings, the export and the print check, and refuses a bad change whole", () => {
    const checks = [pass("seamless_edges"), pass("fabric_width", "warning")];
    const repeat = updateRepeat(t, aditi, T.bagruRepeat, { tile_w_cm: 37.3, tile_h_cm: 37.3, output_item_id: ID.item.monsoonFinal, preflight: checks }, ctx);
    expect(repeat).toMatchObject({ tile_w_cm: 37.3, output_item_id: ID.item.monsoonFinal, preflight: checks });
    expect(error(() => updateRepeat(t, aditi, T.bagruRepeat, { tile_w_cm: -1, dpi: 150 }, ctx))).toBe("Enter a tile width above 0 cm.");
    expect(t.repeats[0]).toMatchObject({ tile_w_cm: 37.3, dpi: 300 });
    expect(error(() => updateRepeat(t, aditi, T.bagruRepeat, { preflight: [{ id: "x" } as never] }, ctx))).toMatch(/print check/);
    expect(error(() => updateRepeat(t, kabir, T.bagruRepeat, { dpi: 150 }, ctx))).toBe("That repeat is not in your Studio.");
  });

  it("deletes a repeat, and its colorways lose only the link", () => {
    deleteRepeat(t, aditi, T.bagruRepeat, ctx);
    expect(t.repeats).toEqual([]);
    expect(t.colorways[0]).toMatchObject({ id: T.lateriteColorway, repeat_id: null });
  });
});

describe("colorways", () => {
  it("saves a colorway of the student's print, colors cleaned and repeats allowed", () => {
    const colorway = createColorway(
      t,
      aditi,
      {
        project_id: ID.project.monsoon,
        source_item_id: ID.item.ajrakh,
        repeat_id: T.bagruRepeat,
        palette: [
          { name: " Raw  khadi ", hex: "#e6dcc8" },
          { name: "Raw khadi", hex: "#E6DCC8" },
        ],
      },
      ctx,
    );
    expect(colorway.palette).toEqual([
      { name: "Raw khadi", hex: "#E6DCC8" },
      { name: "Raw khadi", hex: "#E6DCC8" },
    ]);
    expect(colorway).toMatchObject({ repeat_id: T.bagruRepeat, output_item_id: null, owner_id: aditi.id });
  });

  it("refuses bad colors, too many, another student's repeat and a note as the print", () => {
    const base = { project_id: ID.project.monsoon, source_item_id: ID.item.ajrakh, palette: [{ name: "Sand", hex: "#D9C3A0" }] };
    expect(error(() => createColorway(t, aditi, { ...base, palette: [] }, ctx))).toBe("Choose the colors for this colorway.");
    expect(error(() => createColorway(t, aditi, { ...base, palette: [{ name: "", hex: "#D9C3A0" }] }, ctx))).toMatch(/name and a hex/);
    expect(error(() => createColorway(t, aditi, { ...base, palette: Array(17).fill({ name: "Sand", hex: "#D9C3A0" }) }, ctx))).toMatch(/16 colors/);
    expect(error(() => createColorway(t, aditi, { ...base, source_item_id: ID.item.bagruNote }, ctx))).toMatch(/picture of the print/);
    expect(error(() => createColorway(t, kabir, { ...base, project_id: INDIGO, source_item_id: ID.item.workwearBoard, repeat_id: T.bagruRepeat }, ctx))).toBe(
      "That repeat is not in your Studio.",
    );
  });

  it("updates colors and the export, and deletes", () => {
    const updated = updateColorway(t, aditi, T.lateriteColorway, { palette: [{ name: "Moss", hex: "#2f3b2c" }], output_item_id: ID.item.lateriteWall }, ctx);
    expect(updated).toMatchObject({ palette: [{ name: "Moss", hex: "#2F3B2C" }], output_item_id: ID.item.lateriteWall });
    expect(error(() => updateColorway(t, kabir, T.lateriteColorway, { palette: [] }, ctx))).toBe("That colorway is not in your Studio.");
    deleteColorway(t, aditi, T.lateriteColorway, ctx);
    expect(t.colorways).toEqual([]);
  });
});

describe("weave drafts", () => {
  it("saves a draft from the library with its own fields only", () => {
    const draft = createWeaveDraft(t, aditi, { ...presetDraft("satin5"), project_id: KORA, name: "  " }, ctx);
    expect(draft).toMatchObject({ name: "Untitled draft", shafts: 5, project_id: KORA, owner_id: aditi.id, updated_at: ctx.now });
    expect(Object.keys(draft).sort()).toEqual(
      ["created_at", "epi", "id", "name", "owner_id", "ppi", "project_id", "shafts", "threading", "tieup", "treadles", "treadling", "updated_at", "warp_colors", "weft_colors"].sort(),
    );
  });

  it("refuses a draft past the v1 limits with the engine's message, and keeps the saved one", () => {
    expect(error(() => updateWeaveDraft(t, aditi, T.koraTwill, { shafts: 12 }, ctx))).toBe("Use 2 to 8 shafts.");
    expect(error(() => updateWeaveDraft(t, aditi, T.koraTwill, { tieup: "nope" as never }, ctx))).toMatch(/could not be read/);
    expect(t.weave_drafts[0].shafts).toBe(4);
    const renamed = updateWeaveDraft(t, aditi, T.koraTwill, { name: "Kora twill, plain warp", epi: 44 }, { ...ctx, now: "2026-10-04T09:00:00.000Z" });
    expect(renamed).toMatchObject({ name: "Kora twill, plain warp", epi: 44, updated_at: "2026-10-04T09:00:00.000Z" });
    expect(error(() => deleteWeaveDraft(t, kabir, T.koraTwill, ctx))).toBe("That weave draft is not in your Studio.");
    deleteWeaveDraft(t, aditi, T.koraTwill, ctx);
    expect(t.weave_drafts).toEqual([]);
  });
});

describe("samples", () => {
  it("logs a sample in one tap, cleaned by the engine", () => {
    const sample = createSample(t, aditi, newSampleDraft({ technique: "dyed", fibre: "  Tussar   silk ", tags: ["Natural dye", "natural dye"] }), ctx);
    expect(sample).toMatchObject({ technique: "dyed", fibre: "Tussar silk", tags: ["Natural dye"], project_id: null, stage: null, owner_id: aditi.id });
  });

  it("keeps a sample to the student's project, a stage in it and their own photos", () => {
    const draft = newSampleDraft({ project_id: ID.project.monsoon, stage: "sampling", photo_item_ids: [ID.item.koraSwatch, ID.item.koraSwatch] });
    expect(createSample(t, aditi, draft, ctx).photo_item_ids).toEqual([ID.item.koraSwatch]);
    expect(error(() => createSample(t, aditi, { ...draft, stage: "fit" }, ctx))).toBe("That stage is not in this project.");
    expect(error(() => createSample(t, aditi, { ...draft, photo_item_ids: [ID.item.workwearBoard] }, ctx))).toBe("That item is not in your Swatchbook.");
    expect(error(() => createSample(t, kabir, draft, ctx))).toBe("That project is not in your Studio.");
    expect(error(() => createSample(t, aditi, { ...draft, gsm: 0 }, ctx))).toMatch(/GSM/);
    expect(error(() => createSample(t, aditi, { ...draft, project_id: null, stage: "sampling" }, ctx))).toBe(
      "Pick a project before you pick a stage.",
    );
  });

  it("saves the form again, and deletes", () => {
    const sample = updateSample(t, aditi, T.madderSample, { ...t.samples[0], wash_test: "Held after 5 washes." }, ctx);
    expect(sample).toMatchObject({ id: T.madderSample, wash_test: "Held after 5 washes.", created_at: "2026-08-28T17:30:00+05:30" });
    expect(error(() => updateSample(t, kabir, T.madderSample, t.samples[0], ctx))).toBe("That sample is not in your Studio.");
    deleteSample(t, aditi, T.madderSample);
    expect(t.samples.map((row) => row.id)).toEqual([T.koraSample]);
  });
});

describe("craft studies", () => {
  it("starts empty: no artisans, nothing invented", () => {
    const doc = createCraftDoc(t, aditi, { project_id: ID.project.kolam, craft: " Kolam ", region: "Tamil Nadu" }, ctx);
    expect(doc).toMatchObject({ craft: "Kolam", region: "Tamil Nadu", cluster: "", artisans: [], steps: [], motifs: [], visited_on: null });
    expect(error(() => createCraftDoc(t, aditi, { project_id: ID.project.kolam, visited_on: "2026-02-30" }, ctx))).toMatch(/date of your visit/);
    expect(error(() => createCraftDoc(t, kabir, { project_id: ID.project.kolam }, ctx))).toBe("That project is not in your Studio.");
  });

  it("keeps placeholders exactly as written, and the student's photos only", () => {
    const doc = updateCraftDoc(
      t,
      aditi,
      T.dabuStudy,
      {
        steps: [{ title: " Preparing  the cloth ", notes: "[Notes: which blocks]\nTeak blocks.", photo_item_ids: [ID.item.ajrakh] }],
        motifs: [{ item_id: null, name: "", meaning_as_told: "[as told by the artisan]" }],
        visited_on: "2026-06-20",
      },
      ctx,
    );
    expect(doc.steps).toEqual([{ title: "Preparing the cloth", notes: "[Notes: which blocks]\nTeak blocks.", photo_item_ids: [ID.item.ajrakh] }]);
    expect(doc.motifs[0].meaning_as_told).toBe("[as told by the artisan]");
    expect(doc.visited_on).toBe("2026-06-20");
    expect(error(() => updateCraftDoc(t, aditi, T.dabuStudy, { motifs: [{ item_id: ID.item.workwearBoard, name: "", meaning_as_told: "" }] }, ctx))).toBe(
      "That item is not in your Swatchbook.",
    );
    expect(error(() => updateCraftDoc(t, aditi, T.dabuStudy, { artisans: [{ name: "A", role: "", credit_as: "" } as never] }, ctx))).toMatch(/consent/);
  });

  it("lets only the student record consent; the Assistant's edits lose what it may not write", () => {
    const before = structuredClone(t.craft_docs[0]);
    const doc = updateCraftDoc(
      t,
      aditi,
      T.dabuStudy,
      {
        artisans: before.artisans.map((artisan) => ({ ...artisan, consent: true })),
        motifs: before.motifs.map((motif) => ({ ...motif, meaning_as_told: "A symbol of the river." })),
      },
      ctx,
      { assistant: true },
    );
    expect(doc.artisans.map((artisan) => artisan.consent)).toEqual([true, true, false]);
    expect(doc.motifs.map((motif) => motif.meaning_as_told)).toEqual(before.motifs.map((motif) => motif.meaning_as_told));
    expect(setArtisanConsent(t, aditi, T.dabuStudy, 2, true, ctx).artisans[2].consent).toBe(true);
    expect(error(() => setArtisanConsent(t, aditi, T.dabuStudy, 9, true, ctx))).toBe("That artisan is not in this study.");
    expect(error(() => setArtisanConsent(t, kabir, T.dabuStudy, 0, true, ctx))).toBe("That craft study is not in your Studio.");
  });

  it("keeps the student's placeholders when the Assistant's text is all taken out", () => {
    const before = structuredClone(t.craft_docs[0]);
    const invented = "The cloth is soaked in cow dung overnight.";
    const doc = updateCraftDoc(
      t,
      aditi,
      T.dabuStudy,
      {
        steps: before.steps.map((step) => ({ ...step, title: "Moonlight ritual", notes: invented })),
        tools: "Carved sheesham blocks from Pethapur.",
        interventions: invented,
      },
      ctx,
      { assistant: true },
    );
    // Every step keeps the student's title and their "[Notes: ...]" prompt, not an empty field.
    expect(doc.steps.map((step) => step.notes)).toEqual(before.steps.map((step) => step.notes));
    expect(doc.steps.map((step) => step.title)).toEqual(before.steps.map((step) => step.title));
    // Fields the student had left empty stay empty.
    expect(doc.tools).toBe("");
    expect(doc.interventions).toBe("");
    // A step the Assistant adds has nothing to go back to: its notes stay empty, so the placeholder shows.
    const added = updateCraftDoc(t, aditi, T.dabuStudy, { steps: [...doc.steps, { title: "", notes: invented, photo_item_ids: [] }] }, ctx, {
      assistant: true,
    });
    expect(added.steps.at(-1)!.notes).toBe("");
  });

  it("refuses text over its limit instead of cutting it, so a placeholder is never split", () => {
    const long = `${"a".repeat(110)} [Artisan name]`;
    expect(error(() => updateCraftDoc(t, aditi, T.dabuStudy, { region: long }, ctx))).toBe(
      "Shorten the region to 120 characters or fewer.",
    );
    expect(error(() => createCraftDoc(t, aditi, { project_id: ID.project.kolam, craft: long }, ctx))).toBe(
      "Shorten the craft's name to 120 characters or fewer.",
    );
    const steps = [{ title: "Dyeing", notes: `${"b".repeat(3990)} [Notes: dye]`, photo_item_ids: [] }];
    expect(error(() => updateCraftDoc(t, aditi, T.dabuStudy, { steps }, ctx))).toBe("Shorten a step's notes to 4,000 characters or fewer.");
    expect(t.craft_docs[0].region).not.toBe(long.slice(0, 120));
    // At the limit, the text is kept whole.
    const fits = `${"a".repeat(105)} [Artisan name]`;
    expect(updateCraftDoc(t, aditi, T.dabuStudy, { region: fits }, ctx).region).toBe(fits);
  });

  it("deletes a study", () => {
    deleteCraftDoc(t, aditi, T.dabuStudy, ctx);
    expect(t.craft_docs).toEqual([]);
  });
});

describe("range plans", () => {
  const plan = () => t.range_plans.find((candidate) => candidate.project_id === INDIGO)!;

  it("saves the grid, keeping links only to the student's sketches and the project's materials", () => {
    const looks = structuredClone(plan().looks);
    looks[0].cells.top!.sketch_item_id = ID.item.ajrakh; // Aditi's, not Kabir's
    looks[0].cells.bottom!.sketch_item_id = ID.item.workwearBoard;
    looks[1].cells.top!.material_id = "elsewhere";
    const { plan: saved } = saveRangePlan(t, kabir, INDIGO, looks, ctx);
    expect(saved.looks[0].cells.top!.sketch_item_id).toBeNull();
    expect(saved.looks[0].cells.bottom!.sketch_item_id).toBe(ID.item.workwearBoard);
    expect(saved.looks[1].cells.top!.material_id).toBeNull();
    expect(saved).toMatchObject({ owner_id: kabir.id, updated_at: ctx.now });
    expect(t.range_plans.filter((candidate) => candidate.project_id === INDIGO)).toHaveLength(1);
  });

  it("creates a plan the first time, from untyped looks", () => {
    const project = createProjectFor(kabir);
    const { plan: created } = saveRangePlan(t, kabir, project, [{ name: "Look one", cells: { top: { category: "Shirt" } } }, "junk"], ctx);
    expect(created.looks).toHaveLength(2);
    expect(created.looks[0].cells.top?.category).toBe("Shirt");
    expect(error(() => saveRangePlan(t, aditi, INDIGO, [], ctx))).toBe("That project is not in your Studio.");
  });

  it("moves fittings and quantities with their looks, and asks before deleting a look's fittings", () => {
    // Remove look 3: look 4's chore coat fittings become look 3's.
    const { looks, renumbering } = removeLook(plan().looks, 3);
    const saved = saveRangePlan(t, kabir, INDIGO, looks, ctx, { renumbering });
    expect(saved.plan.looks).toHaveLength(5);
    expect(t.fittings.map((fitting) => fitting.look_no)).toEqual([3, 3]);
    const denim = t.materials.find((material) => material.id === T.denim)!;
    expect(denim.qty_per_look).toEqual({ "1": 1.4, "2": 3.1, "3": 4, "4": 3.9, "5": 3.6 });
    expect(saved.droppedQuantities).toContainEqual({ material_id: T.denim, look_no: 3, qty: 3.2 });

    // Removing the look that has fittings is refused until the screen says to delete them.
    const again = removeLook(saved.plan.looks, 3);
    expect(error(() => saveRangePlan(t, kabir, INDIGO, again.looks, ctx, { renumbering: again.renumbering }))).toBe(
      "Look 3 has fittings logged. Delete them with the look, or keep the look.",
    );
    expect(t.fittings).toHaveLength(2);
    const removed = saveRangePlan(t, kabir, INDIGO, again.looks, ctx, { renumbering: again.renumbering, removeFittings: true });
    expect(removed.removedFittings.map((fitting) => fitting.id)).toEqual([T.choreCoatFit1, T.choreCoatFit2]);
    expect(t.fittings).toEqual([]);
    expect(error(() => saveRangePlan(t, kabir, INDIGO, again.looks, ctx, { renumbering: [{ from: 0, to: 1 }] }))).toMatch(/could not follow/);
  });

  it("treats a plan saved shorter without a renumbering as its last looks removed", () => {
    const buttons = () => t.materials.find((material) => material.id === T.buttons)!;
    const firstThree = plan().looks.slice(0, 3);
    // Look 4 has the chore coat's fittings: refused, nothing changes.
    expect(error(() => saveRangePlan(t, kabir, INDIGO, firstThree, ctx))).toBe(
      "Look 4 has fittings logged. Delete them with the look, or keep the look.",
    );
    expect(plan().looks).toHaveLength(6);
    expect(t.fittings.map((fitting) => fitting.look_no)).toEqual([4, 4]);
    expect(buttons().qty_per_look).toEqual({ "1": 7, "2": 5, "4": 13, "5": 13, "6": 10 });

    // With removeFittings the fittings go with their look, and the quantities of looks 4 to 6 are dropped and reported.
    const saved = saveRangePlan(t, kabir, INDIGO, firstThree, ctx, { removeFittings: true });
    expect(saved.plan.looks).toHaveLength(3);
    expect(saved.removedFittings.map((fitting) => fitting.id)).toEqual([T.choreCoatFit1, T.choreCoatFit2]);
    expect(t.fittings).toEqual([]);
    expect(buttons().qty_per_look).toEqual({ "1": 7, "2": 5 });
    expect(saved.droppedQuantities).toEqual(
      expect.arrayContaining([
        { material_id: T.buttons, look_no: 4, qty: 13 },
        { material_id: T.buttons, look_no: 6, qty: 10 },
      ]),
    );
  });

  it("drops a trailing look with no fittings without asking, and refuses a renumbering past the new count", () => {
    const five = plan().looks.slice(0, 5);
    const saved = saveRangePlan(t, kabir, INDIGO, five, ctx);
    expect(saved.removedFittings).toEqual([]);
    expect(t.fittings.map((fitting) => fitting.look_no)).toEqual([4, 4]);
    expect(saved.droppedQuantities).toContainEqual({ material_id: T.denim, look_no: 6, qty: 3.6 });
    expect(error(() => saveRangePlan(t, kabir, INDIGO, five, ctx, { renumbering: [{ from: 4, to: 6 }] }))).toMatch(/could not follow/);
    expect(error(() => saveRangePlan(t, kabir, INDIGO, five, ctx, { renumbering: [{ from: 4, to: 3 }, { from: 4, to: 2 }] }))).toMatch(
      /could not follow/,
    );
    // A first plan shorter than the looks the Fit Log already used keeps those fittings (there were no looks to remove).
    const project = createProjectFor(kabir);
    createFitting(t, kabir, project, { look_no: 5, fitted_on: "2026-09-20" }, ctx);
    saveRangePlan(t, kabir, project, [{ name: "Look one", cells: {} }], ctx);
    expect(t.fittings.filter((fitting) => fitting.project_id === project).map((fitting) => fitting.look_no)).toEqual([5]);
  });
});

/** A new empty project for the student, for the tests that need one. */
function createProjectFor(owner: Profile): string {
  const id = `project-${++ids}`;
  t.projects.push({ ...structuredClone(t.projects.find((project) => project.owner_id === owner.id)!), id, slug: id, published_at: null });
  return id;
}

describe("materials", () => {
  const input = {
    kind: "trim" as const,
    name: " Copper rivets ",
    swatch_item_id: null,
    supplier: " ",
    city: null,
    unit_price: 2.555,
    unit: "piece" as const,
    qty_per_look: { "1": 8, "2": 0, x: 3 } as never,
    notes: null,
  };

  it("adds a trim, cleaned, on the student's project", () => {
    const material = createMaterial(t, kabir, INDIGO, { ...input, qty_per_look: { "1": 8, "2": 0 } }, ctx);
    expect(material).toMatchObject({ name: "Copper rivets", supplier: null, unit_price: 2.56, qty_per_look: { "1": 8 }, owner_id: kabir.id });
  });

  it("refuses with the engine's messages", () => {
    expect(error(() => createMaterial(t, kabir, INDIGO, input, ctx))).toBe("Pick looks from the range plan by their number.");
    expect(error(() => createMaterial(t, kabir, INDIGO, { ...input, qty_per_look: {}, name: "" }, ctx))).toBe("Give this trim a name.");
    expect(error(() => createMaterial(t, aditi, INDIGO, { ...input, qty_per_look: {} }, ctx))).toBe("That project is not in your Studio.");
    expect(error(() => createMaterial(t, kabir, INDIGO, { ...input, qty_per_look: {}, swatch_item_id: ID.item.ajrakh }, ctx))).toBe(
      "That item is not in your Swatchbook.",
    );
  });

  it("updates a row, and deleting it keeps the fabric's name in the range", () => {
    const denim = t.materials.find((material) => material.id === T.denim)!;
    updateMaterial(t, kabir, T.denim, { ...denim, unit_price: 400 }, ctx);
    expect(t.materials.find((material) => material.id === T.denim)?.unit_price).toBe(400);
    deleteMaterial(t, kabir, T.denim, ctx);
    const cells = t.range_plans[0].looks.flatMap((look) => Object.values(look.cells)).filter((cell) => cell?.fabric === "Denim");
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.every((cell) => cell?.material_id === null)).toBe(true);
    expect(error(() => deleteMaterial(t, aditi, T.chambray, ctx))).toBe("That material is not in your Studio.");
  });
});

describe("fittings", () => {
  it("logs the next fitting of a look", () => {
    const fitting = createFitting(t, kabir, INDIGO, { look_no: 4, fitted_on: "2026-09-29", changes: "  Final pocket position\n" }, ctx);
    expect(fitting).toMatchObject({ look_no: 4, fit_no: 3, changes: "Final pocket position", issues: "", owner_id: kabir.id, measured: {} });
  });

  it("saves what was measured, replacing what was there, and keeps it when the form saves", () => {
    setFitMeasured(t, kabir, T.choreCoatFit2, { A: 117.456, B: 52 }, ctx);
    expect(t.fittings.find((fitting) => fitting.id === T.choreCoatFit2)?.measured).toEqual({ A: 117.46, B: 52 });
    // A cleared point is gone; what is not a measurement is left out.
    setFitMeasured(t, kabir, T.choreCoatFit2, { A: 116, C: -2 }, ctx);
    expect(t.fittings.find((fitting) => fitting.id === T.choreCoatFit2)?.measured).toEqual({ A: 116 });
    updateFitting(t, kabir, T.choreCoatFit2, { issues: "Hem dips at the back" }, ctx);
    expect(t.fittings.find((fitting) => fitting.id === T.choreCoatFit2)?.measured).toEqual({ A: 116 });
    expect(error(() => setFitMeasured(t, aditi, T.choreCoatFit2, { A: 1 }, ctx))).toBe("That fitting is not in your Studio.");
  });

  it("refuses with the engine's messages", () => {
    expect(error(() => createFitting(t, kabir, INDIGO, { look_no: 4, fit_no: 2, fitted_on: "2026-09-29" }, ctx))).toBe(
      "Look 4 already has fit 2. Log this one as fit 3.",
    );
    expect(error(() => createFitting(t, kabir, INDIGO, { look_no: 9, fitted_on: "2026-09-29" }, ctx))).toBe("Pick a look from the range plan.");
    expect(error(() => createFitting(t, kabir, INDIGO, { look_no: 1, fitted_on: "soon" }, ctx))).toBe("Enter the date of the fitting.");
    expect(
      error(() => createFitting(t, kabir, INDIGO, { look_no: 1, fitted_on: "2026-09-29", photo_item_ids: [ID.item.ajrakh] }, ctx)),
    ).toBe("That item is not in your Swatchbook.");
  });

  it("updates and deletes", () => {
    expect(updateFitting(t, kabir, T.choreCoatFit2, { next_steps: "Cut fit 3 in denim 10oz." }, ctx).next_steps).toBe("Cut fit 3 in denim 10oz.");
    expect(error(() => updateFitting(t, kabir, T.choreCoatFit2, { fit_no: 1 }, ctx))).toMatch(/already has fit 1/);
    expect(error(() => updateFitting(t, aditi, T.choreCoatFit2, {}, ctx))).toBe("That fitting is not in your Studio.");
    deleteFitting(t, kabir, T.choreCoatFit1, ctx);
    expect(t.fittings.map((fitting) => fitting.id)).toEqual([T.choreCoatFit2]);
  });
});

describe("print exports", () => {
  const input = () => ({
    id: "export-1",
    project_id: ID.project.monsoon,
    preset: "fabric_sample" as const,
    source_item_id: ID.item.ajrakh,
    preflight: [pass("seamless_edges"), pass("color_mode", "info")],
    storage_path: `${ID.aditi}/export-1.png`,
  });

  it("records an export whose print check has no error", () => {
    const row = recordPrintExport(t, aditi, input(), ctx);
    expect(row).toMatchObject({ id: "export-1", partner_id: null, sent_at: null, owner_id: aditi.id });
    expect(error(() => recordPrintExport(t, aditi, input(), ctx))).toBe("That export was saved already.");
  });

  it("refuses an error in the check, another student's file, an unknown preset and another's source", () => {
    expect(error(() => recordPrintExport(t, aditi, { ...input(), preflight: [pass("resolution", "error")] }, ctx))).toBe(
      "Fix the errors in the print check before you export.",
    );
    expect(error(() => recordPrintExport(t, aditi, { ...input(), storage_path: `${kabir.id}/export-1.png` }, ctx))).toBe("That file is not yours to save.");
    expect(error(() => recordPrintExport(t, aditi, { ...input(), preset: "poster" as never }, ctx))).toBe("Choose what to print.");
    expect(error(() => recordPrintExport(t, aditi, { ...input(), source_item_id: ID.item.workwearBoard }, ctx))).toBe(
      "That item is not in your Swatchbook.",
    );
    expect(t.print_exports).toEqual([]);
  });

  it("records each send, never a placeholder partner", () => {
    recordPrintExport(t, aditi, input(), ctx);
    const first = sendPrintExport(t, aditi, "export-1", "placeholder-textile-1", ctx);
    expect(first).toMatchObject({ id: "export-1", partner_id: null, sent_at: ctx.now });
    t.print_partners.push({ id: "real-1", name: "A real printer", city: "Chennai", type: "textile", services: [], contact: {}, notes: null, active: true });
    const second = sendPrintExport(t, aditi, "export-1", "real-1", ctx);
    expect(second).toMatchObject({ partner_id: "real-1", storage_path: input().storage_path });
    expect(second.id).not.toBe("export-1");
    expect(t.print_exports).toHaveLength(2);
    expect(error(() => sendPrintExport(t, aditi, "export-1", "gone", ctx))).toBe("That print partner is not on the list.");
    expect(error(() => sendPrintExport(t, kabir, "export-1", null, ctx))).toBe("That export is not in your Studio.");
  });
});
