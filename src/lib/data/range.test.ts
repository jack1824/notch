import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { buildSeed } from "../store/seed";
import { looksInUse, rangePalette, rangePlannerView } from "./range";
import { studentOf } from "./studio";

// The Range Planner's view on the seed: Kabir's six looks of Indigo workwear, the colors and
// fabrics a cell picks from, and what each look number holds in the Fit Log and the materials.

const t = buildSeed();
const kabir = studentOf(t, "kabirmenon");
const aditi = studentOf(t, "aditirao");
const INDIGO = SHOWCASE_ID.project.kabirIndigo;

describe("rangePlannerView", () => {
  const view = rangePlannerView(t, kabir, INDIGO);

  it("names the project and its range stage as the mockup's header does", () => {
    expect(view?.project).toMatchObject({
      id: INDIGO,
      title: "Indigo workwear, zero waste",
      contextLine: "Indigo workwear, zero waste  |  Stage 5, Range plan",
      stageLine: "Stage 5, Range plan",
      href: `/studio/workbench/${INDIGO}`,
      plannedLooks: 6,
    });
  });

  it("reads the stored plan: six looks, with the mockup's pieces", () => {
    expect(view?.plan?.looks).toHaveLength(6);
    expect(view?.plan?.looks[3].cells.outerwear).toMatchObject({ category: "Chore coat", length: "hip" });
  });

  it("offers the project palette, its fabrics by name and every material by id", () => {
    expect(view?.palette.map((color) => color.name)).toEqual(["Indigo", "Faded denim", "Unbleached", "Rust thread"]);
    expect(view?.fabrics.map((fabric) => fabric.name)).toEqual(["Chambray", "Denim", "Denim 10oz", "Unbleached"]);
    expect(view?.materials).toHaveLength(5);
  });

  it("links the project's other tools", () => {
    expect(view?.links).toMatchObject({
      lineup: `/studio/workbench/${INDIGO}/lineup`,
      fit: `/studio/workbench/${INDIGO}/fit`,
      materials: `/studio/workbench/${INDIGO}/materials`,
      techPack: `/studio/tools/tech-pack/${INDIGO}`,
    });
  });

  it("adds Range Critic notes to the Range plan stage", () => {
    expect(view?.notesStage).toEqual({ label: "Range plan" });
  });

  it("opens with no plan, and no stage line, on a project whose template has no Range Planner", () => {
    const kolam = rangePlannerView(t, aditi, ID.project.kolam);
    expect(kolam?.plan).toBeNull();
    expect(kolam?.project.contextLine).toBe("Kolam, knitted");
    expect(kolam?.project.stageLine).toBeNull();
    expect(kolam?.notesStage).toBeNull();
  });

  it("is null for another student's project or an unknown one", () => {
    expect(rangePlannerView(t, kabir, ID.project.monsoon)).toBeNull();
    expect(rangePlannerView(t, kabir, "not-a-project")).toBeNull();
  });
});

describe("looksInUse", () => {
  it("counts each look's fittings and the materials with a quantity for it", () => {
    expect(looksInUse(t, kabir, INDIGO)).toEqual([
      { look_no: 1, fittings: 0, materials: 3 },
      { look_no: 2, fittings: 0, materials: 2 },
      { look_no: 3, fittings: 0, materials: 1 },
      { look_no: 4, fittings: 2, materials: 3 },
      { look_no: 5, fittings: 0, materials: 3 },
      { look_no: 6, fittings: 0, materials: 2 },
    ]);
  });

  it("counts nothing for another student", () => {
    expect(looksInUse(t, aditi, INDIGO)).toEqual([]);
  });
});

describe("rangePalette", () => {
  it("keeps a color the plan uses after the palette lost it, once, in capitals, in the order the plan uses it", () => {
    const plan = rangePlannerView(t, kabir, INDIGO)?.plan?.looks ?? [];
    const palette = rangePalette([{ name: "Indigo", hex: "#2e3a87" }], plan);
    expect(palette.map((color) => color.hex)).toEqual(["#2E3A87", "#6C7FA8", "#9A4A26", "#E8E4D8"]);
  });
});
