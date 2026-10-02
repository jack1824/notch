import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import { BASE_CLOTHS, repeatLabel, repeatMakerView } from "./repeat";
import { studentOf } from "./studio";

// The Repeat Maker's view on the seed: Aditi's Bagru half-drop on Monsoon opens, its motif is
// listed though the seed's picture has no file, and a fashion student gets their lead project
// with no stage.

const t = buildSeed();
const aditi = studentOf(t, "aditirao");
const kabir = studentOf(t, "kabirmenon");
const KORA = "00000000-0000-4000-8000-000000000205";

describe("repeatMakerView", () => {
  it("opens Monsoon's newest repeat in the stage that offers the tool", () => {
    const view = repeatMakerView(t, aditi)!;
    expect(view.project.id).toBe(ID.project.monsoon);
    expect(view.context).toBe("Monsoon, reworked in khadi  |  Stage 5, Repeats, colorways and weaves");
    expect(view.stage).toBe("develop");
    expect(view.repeat?.id).toBe(ID.toolkit.bagruRepeat);
    expect(view.repeats).toEqual([
      {
        id: ID.toolkit.bagruRepeat,
        label: "Half-drop, 28 x 28 cm",
        motifLabel: expect.any(String),
        outputSrc: null,
        createdAt: "2026-08-12T16:20:00+05:30",
      },
    ]);
    expect(view.colorwaysHref).toBe(`/studio/tools/colorways?project=${ID.project.monsoon}&repeat=${ID.toolkit.bagruRepeat}`);
  });

  it("lists the open repeat's motif even without a file, and only pictures with files otherwise", () => {
    const view = repeatMakerView(t, aditi)!;
    expect(view.motifs.map((motif) => motif.id)).toContain(ID.item.ajrakh);
    expect(view.motifs.every((motif) => motif.src !== null || motif.id === ID.item.ajrakh)).toBe(true);
    expect(view.motifs.every((motif) => motif.kind === "image")).toBe(true);
  });

  it("offers the base cloths, then the project's palette, each color once", () => {
    const view = repeatMakerView(t, aditi)!;
    expect(view.backgrounds.slice(0, 4)).toEqual(BASE_CLOTHS);
    const hexes = view.backgrounds.map((color) => color.hex.toUpperCase());
    expect(new Set(hexes).size).toBe(hexes.length);
    // Monsoon's palette has raw khadi, which is not listed twice.
    expect(hexes.filter((hex) => hex === "#E6DCC8")).toHaveLength(1);
  });

  it("opens a blank repeat on ?new, another project on ?project, and a repeat on its own project", () => {
    expect(repeatMakerView(t, aditi, { fresh: true })?.repeat).toBeNull();
    const kora = repeatMakerView(t, aditi, { projectId: KORA })!;
    expect(kora.project.id).toBe(KORA);
    expect(kora.repeat).toBeNull();
    expect(kora.repeats).toEqual([]);
    const asked = repeatMakerView(t, aditi, { projectId: KORA, repeatId: ID.toolkit.bagruRepeat })!;
    expect(asked.project.id).toBe(ID.project.monsoon);
    expect(asked.repeat?.id).toBe(ID.toolkit.bagruRepeat);
  });

  it("never opens another student's repeat", () => {
    const view = repeatMakerView(t, kabir, { repeatId: ID.toolkit.bagruRepeat })!;
    expect(view.repeat).toBeNull();
    expect(view.stage).toBeNull();
    expect(view.context).toBe("Indigo workwear, zero waste");
  });

  it("is null for a student with no active project", () => {
    const bare = buildSeed();
    for (const project of bare.projects) project.status = "archived";
    expect(repeatMakerView(bare, studentOf(bare, "aditirao"))).toBeNull();
  });
});

describe("repeatLabel", () => {
  it("names the layout and the size", () => {
    expect(repeatLabel({ layout: "custom", tile_w_cm: 37.333, tile_h_cm: 28 })).toBe("Custom, 37.3 x 28 cm");
  });
});
