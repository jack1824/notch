import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import { printStudioView } from "./print";
import { studentOf } from "./studio";

// Print Studio's view on the seed (whose pictures have no files, so the tests give two of
// Aditi's a file): what can be printed, which picture is a Repeat Maker tile, what opens, and
// the placeholder partners.

const AJRAKH = ID.item.ajrakh;
const LATERITE = "00000000-0000-4000-8000-000000000402";

function withFiles(): Tables {
  const t = buildSeed();
  for (const item of t.items) {
    if (item.id === AJRAKH) item.storage_path = `${ID.aditi}/${AJRAKH}.png`;
    if (item.id === LATERITE) item.storage_path = `${ID.aditi}/${LATERITE}.jpg`;
  }
  const repeat = t.repeats.find((row) => row.id === ID.toolkit.bagruRepeat)!;
  repeat.output_item_id = AJRAKH;
  return t;
}

describe("printStudioView", () => {
  it("lists only pictures with a file, naming the Repeat Maker tile and each file's type", () => {
    const t = withFiles();
    const view = printStudioView(t, studentOf(t, "aditirao"));
    expect(view.files.map((file) => file.id).sort()).toEqual([AJRAKH, LATERITE].sort());
    const tile = view.files.find((file) => file.id === AJRAKH)!;
    expect(tile.fileType).toBe("png");
    expect(tile.repeat).toEqual({
      id: ID.toolkit.bagruRepeat,
      label: "Half-drop, 28 x 28 cm",
      layout: "half_drop",
      offsetXPct: 0,
      offsetYPct: 50,
      tileWidthCm: 28,
      tileHeightCm: 28,
      dpi: 300,
      fabricWidthCm: 112,
    });
    expect(view.files.find((file) => file.id === LATERITE)).toMatchObject({ fileType: "jpeg", repeat: null, colorwayPalette: null });
  });

  it("gives a colorway's saved recolor its colors, for the colorway sheet's names and hex", () => {
    const t = withFiles();
    const colorway = t.colorways.find((row) => row.id === ID.toolkit.lateriteColorway)!;
    colorway.output_item_id = LATERITE;
    const view = printStudioView(t, studentOf(t, "aditirao"));
    expect(view.files.find((file) => file.id === LATERITE)?.colorwayPalette).toEqual(colorway.palette);
    expect(view.files.find((file) => file.id === AJRAKH)?.colorwayPalette).toBeNull();
  });

  it("opens on the project's newest saved tile as a fabric sample", () => {
    const t = withFiles();
    const view = printStudioView(t, studentOf(t, "aditirao"));
    expect(view.project?.id).toBe(ID.project.monsoon);
    expect(view.initial).toEqual({ preset: "fabric_sample", itemId: AJRAKH });
    expect(view.context).toBe("Monsoon, reworked in khadi  |  Stage 8, Final collection");
  });

  it("takes the file and preset asked for, and refuses what is not the student's", () => {
    const t = withFiles();
    const aditi = studentOf(t, "aditirao");
    expect(printStudioView(t, aditi, { itemId: LATERITE, preset: "a2_display_board" }).initial).toEqual({
      preset: "a2_display_board",
      itemId: LATERITE,
    });
    expect(printStudioView(t, aditi, { itemId: "someone-else", preset: "poster" }).initial).toEqual({
      preset: "fabric_sample",
      itemId: AJRAKH,
    });
    const kabir = studentOf(t, "kabirmenon");
    const his = printStudioView(t, kabir, { itemId: AJRAKH, repeatId: ID.toolkit.bagruRepeat });
    expect(his.initial).toEqual({ preset: "a3_jury_board", itemId: null });
    expect(his.files).toEqual([]);
  });

  it("offers the bracketed placeholder partners, never invented ones nor a city that is not the student's", () => {
    const t = withFiles();
    const view = printStudioView(t, studentOf(t, "aditirao"));
    expect(view.partners.textile.map((partner) => partner.name)).toEqual([
      "[Digital textile printer]",
      "[Second textile printer]",
    ]);
    expect(view.partners.paper.map((partner) => partner.name)).toEqual(["[Paper print shop]", "[Second print shop]"]);
    expect(view.partnerCity).toBeNull();
    expect(view.partners.textile.every((partner) => partner.city === "")).toBe(true);
    const aditi = studentOf(t, "aditirao");
    expect(view.partnerNote).toEqual(
      aditi.city
        ? { text: `Notch has no print partners listed in ${aditi.city} yet. Name a printer you know in the message.`, askCity: false }
        : expect.objectContaining({ askCity: true }),
    );
    expect(view.studentName).toBe("Aditi Rao");
    // A student elsewhere, or with no city, is never told about another city.
    const pune = printStudioView(t, { ...aditi, city: "Pune" });
    expect(pune.partnerCity).toBeNull();
    expect(pune.partnerNote?.text).toContain("in Pune yet");
    const nowhere = printStudioView(t, { ...aditi, city: "" });
    expect(nowhere.partnerNote).toMatchObject({ askCity: true });
  });

  it("puts the project's name and palette on a board, under its mood stage's label", () => {
    const t = withFiles();
    const view = printStudioView(t, studentOf(t, "aditirao"));
    expect(view.board.title).toBe("Monsoon, reworked in khadi");
    expect(view.board.label).toBe("Mood and color");
    expect(view.board.palette.length).toBeLessThanOrEqual(4);
    expect(view.board.caption).toBe("Aditi Rao  |  Monsoon, reworked in khadi");
  });

  it("still opens for a student with no active project", () => {
    const t = withFiles();
    for (const project of t.projects) project.status = "archived";
    const view = printStudioView(t, studentOf(t, "aditirao"));
    expect(view.project).toBeNull();
    expect(view.context).toBeNull();
    expect(view.board.caption).toBe("Aditi Rao");
    expect(view.files.length).toBe(2);
  });
});
