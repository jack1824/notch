import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { buildSeed } from "../store/seed";
import type { TechPack } from "../types";
import { fitDateLabel, fitLogView, initialFitLook } from "./fit";
import { studentOf } from "./studio";

// The Fit Log's view on the seed: Kabir's six looks, look 4's two fittings of the chore coat
// (FitLog.dc.html), their notes as numbered lines, and the tech pack a look is checked against.

const t = buildSeed();
const kabir = studentOf(t, "kabirmenon");
const aditi = studentOf(t, "aditirao");
const INDIGO = SHOWCASE_ID.project.kabirIndigo;

describe("fitLogView", () => {
  const view = fitLogView(t, kabir, INDIGO);

  it("lists every look of the plan with its number of fittings", () => {
    expect(view?.looks.map((look) => [look.lookNo, look.countLabel])).toEqual([
      [1, "0 fits"],
      [2, "0 fits"],
      [3, "0 fits"],
      [4, "2 fits"],
      [5, "0 fits"],
      [6, "0 fits"],
    ]);
    expect(view?.project.contextLine).toBe("Indigo workwear, zero waste  |  Stage 7, Pattern, toile and fit");
    expect(view?.planLooks).toBe(6);
  });

  it("titles a look from the plan and gives its fittings in order, notes as lines", () => {
    const look = view?.looks[3];
    expect(look?.title).toBe("Look 4, chore coat");
    expect(look?.nextFitNo).toBe(3);
    expect(look?.fittings.map((fitting) => [fitting.name, fitting.dateLabel])).toEqual([
      ["Fit 1", "8 Sep 2026"],
      ["Fit 2", "19 Sep 2026"],
    ]);
    expect(look?.fittings[0].issues).toEqual([
      "Shoulder too wide, drops 3 cm past the shoulder point",
      "Sleeve twists forward at the elbow",
      "Pocket placement too low to reach tools",
    ]);
    expect(look?.fittings[1].changes).toHaveLength(3);
    expect(look?.fittings[1].nextSteps).toBe("Cut fit 3 in the denim.");
    expect(look?.fittings[0].photos).toEqual({ front: null, side: null, back: null });
  });

  it("opens on the look fitted last", () => {
    expect(view?.initialLook).toBe(4);
    expect(fitLogView(t, kabir, INDIGO, "2")?.initialLook).toBe(2);
    expect(fitLogView(t, kabir, INDIGO, "99")?.initialLook).toBe(4);
    expect(initialFitLook([])).toBeNull();
  });

  it("has no spec without a tech pack that names the look", () => {
    expect(view?.techPack).toBeNull();
    expect(view?.looks.every((look) => look.spec === null)).toBe(true);
  });

  it("checks a look against the tech pack that names it", () => {
    const tables = buildSeed();
    const pack: TechPack = {
      id: "test-pack",
      project_id: INDIGO,
      look_name: "Look 4, chore coat",
      sizes: ["S", "M", "L"],
      sample_size: "M",
      measurements: [{ code: "A", name: "Chest", values: { M: 112 }, tolerance: 1 }],
      bom: [],
      flats: { front: null, back: null, callouts: [] },
      updated_at: "2026-10-01T10:00:00Z",
    };
    tables.tech_packs.push(pack);
    const withPack = fitLogView(tables, kabir, INDIGO);
    expect(withPack?.techPack).toEqual({ lookName: "Look 4, chore coat", lookNo: 4 });
    expect(withPack?.looks[3].spec).toMatchObject({ lookName: "Look 4, chore coat", sample_size: "M" });
    expect(withPack?.looks[0].spec).toBeNull();
  });

  it("is null for another student's project", () => {
    expect(fitLogView(t, kabir, ID.project.monsoon)).toBeNull();
    expect(fitLogView(t, aditi, INDIGO)).toBeNull();
  });

  it("lists no looks for a project without a plan or a planned count", () => {
    expect(fitLogView(t, aditi, SHOWCASE_ID.project.kora)?.looks).toEqual([]);
  });
});

describe("fitDateLabel", () => {
  it("writes a calendar date the same everywhere", () => {
    expect(fitDateLabel("2026-09-08")).toBe("8 Sep 2026");
    expect(fitDateLabel("2026-12-31")).toBe("31 Dec 2026");
    expect(fitDateLabel("not a date")).toBe("not a date");
  });
});
