import { describe, expect, it } from "vitest";
import { paletteSources } from "../colorway";
import { ID } from "../mock";
import { SHOWCASE_ID } from "../mock/showcase";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import {
  choosePrint,
  colorwayPrints,
  colorwayStudioView,
  itemPrintId,
  paletteInputs,
  repeatCaption,
  repeatPrintId,
  savedPrintId,
  type PrintOption,
} from "./colorway";
import { studentOf } from "./studio";
import { toolProjects } from "./toolkit-common";

// Colorway Studio's reads on the seed: the project it opens on, the prints (the Bagru repeat
// first), the saved Laterite colorway reopening on its repeat, and the palette sources.

const T = ID.toolkit;
const MONSOON = ID.project.monsoon;

function seed(): Tables {
  return buildSeed();
}

describe("colorwayStudioView", () => {
  it("opens Aditi's Monsoon project on the repeat its saved colorway was made from", () => {
    const t = seed();
    const view = colorwayStudioView(t, studentOf(t, "aditirao"))!;
    expect(view.project.id).toBe(MONSOON);
    expect(view.contextLine).toBe("Monsoon, reworked in khadi  |  Stage 5, Repeats, colorways and weaves");
    expect(view.printId).toBe(repeatPrintId(T.bagruRepeat));
    expect(view.saved).toHaveLength(1);
    expect(view.saved[0]).toMatchObject({
      id: T.lateriteColorway,
      printId: repeatPrintId(T.bagruRepeat),
      outputSrc: null,
    });
    expect(view.saved[0].palette.map((color) => color.name)).toEqual(["Sand", "Rust", "Wet stone"]);
    expect(view.repeatMakerHref).toBe(`/studio/tools/repeat-maker?project=${MONSOON}`);
    expect(view.studentName).toBe("Aditi Rao");
  });

  it("lists the project's repeat first, drawn from its motif in the repeat's layout", () => {
    const t = seed();
    const view = colorwayStudioView(t, studentOf(t, "aditirao"))!;
    const [repeat, ...pictures] = view.prints;
    expect(repeat).toMatchObject({
      kind: "repeat",
      itemId: ID.item.ajrakh,
      repeatId: T.bagruRepeat,
      label: "Ajrakh board",
      caption: "Ajrakh board, half-drop, 28 cm",
      src: null,
      inProject: true,
      repeat: {
        layout: "half_drop",
        tileWidthCm: 28,
        tileHeightCm: 28,
        background: "#E6DCC8",
        scale: 100,
      },
    });
    expect(repeat.palette.map((color) => color.name)).toEqual(["Madder red", "Indigo", "Charcoal", "Raw khadi"]);
    // Pictures follow: only images, none of them notes, each drawable (a file or a palette).
    expect(pictures.every((print) => print.kind === "item" && (print.src !== null || print.palette.length > 0))).toBe(true);
    expect(pictures.some((print) => print.itemId === ID.item.bagruNote)).toBe(false);
    expect(pictures.find((print) => print.itemId === ID.item.ajrakh)?.inProject).toBe(true);
  });

  it("opens the print asked for, and another project when asked", () => {
    const t = seed();
    const aditi = studentOf(t, "aditirao");
    const asked = colorwayStudioView(t, aditi, {
      printId: itemPrintId(ID.item.lateriteWall),
    })!;
    expect(asked.printId).toBe(itemPrintId(ID.item.lateriteWall));
    const kora = colorwayStudioView(t, aditi, {
      projectId: SHOWCASE_ID.project.kora,
    })!;
    expect(kora.project.title).toBe("Kora cotton, woven");
    expect(kora.saved).toEqual([]);
    // No repeat and no saved colorway: the first picture (the project's own first).
    expect(kora.printId).toBe(kora.prints[0].id);
  });

  it("works for a fashion student too, and is null without an active project", () => {
    const t = seed();
    const kabir = colorwayStudioView(t, studentOf(t, "kabirmenon"))!;
    expect(kabir.project.title).toBe("Indigo workwear, zero waste");
    expect(kabir.prints.every((print) => print.kind === "item")).toBe(true);
    for (const project of t.projects) project.status = "archived";
    expect(colorwayStudioView(t, studentOf(t, "aditirao"))).toBeNull();
  });

  it("never lists another student's pictures or colorways", () => {
    const t = seed();
    const kabir = colorwayStudioView(t, studentOf(t, "kabirmenon"))!;
    const aditiItems = new Set(t.items.filter((item) => item.owner_id === ID.aditi).map((item) => item.id));
    expect(kabir.prints.some((print) => aditiItems.has(print.itemId))).toBe(false);
    expect(kabir.saved).toEqual([]);
    expect(kabir.palettes.items.some((item) => aditiItems.has(item.id))).toBe(false);
  });
});

describe("prints", () => {
  it("uses a repeat's exported file when it has one", () => {
    const t = seed();
    const aditi = studentOf(t, "aditirao");
    const lateriteWall = t.items.find((item) => item.id === ID.item.lateriteWall)!;
    lateriteWall.storage_path = `${aditi.id}/${lateriteWall.id}.png`;
    t.repeats[0].output_item_id = lateriteWall.id;
    const project = toolProjects(t, aditi, "colorway_studio")[0];
    const [repeat] = colorwayPrints(t, aditi, project);
    expect(repeat).toMatchObject({
      id: repeatPrintId(T.bagruRepeat),
      itemId: lateriteWall.id,
      label: "Ajrakh board",
      src: `/api/files/${aditi.id}/${lateriteWall.id}.png`,
      repeat: null,
    });
    // The saved colorway recolored the motif, not the exported file: it reopens on the motif.
    expect(savedPrintId({ repeat_id: T.bagruRepeat, source_item_id: ID.item.ajrakh }, [repeat])).toBe(
      itemPrintId(ID.item.ajrakh),
    );
    expect(savedPrintId({ repeat_id: T.bagruRepeat, source_item_id: lateriteWall.id }, [repeat])).toBe(repeat.id);
  });

  it("skips a picture with neither a file nor colors", () => {
    const t = seed();
    const aditi = studentOf(t, "aditirao");
    t.items.find((item) => item.id === ID.item.monsoonSky)!.palette = [];
    const prints = colorwayPrints(t, aditi, toolProjects(t, aditi, "colorway_studio")[0]);
    expect(prints.some((print) => print.itemId === ID.item.monsoonSky)).toBe(false);
  });

  it("chooses the print asked for, then the saved one's, then a repeat, then a picture with a file", () => {
    const print = (id: string, kind: PrintOption["kind"], src: string | null): PrintOption => ({ id, kind, src }) as PrintOption;
    const prints = [print("item:a", "item", null), print("item:b", "item", "/b.png"), print("repeat:c", "repeat", null)];
    const saved = [
      {
        id: "s",
        printId: "item:a",
        palette: [],
        outputSrc: null,
        createdAt: "",
      },
    ];
    expect(choosePrint(prints, saved, "item:b")?.id).toBe("item:b");
    expect(choosePrint(prints, saved, "unknown")?.id).toBe("item:a");
    expect(choosePrint(prints, [])?.id).toBe("repeat:c");
    expect(choosePrint(prints.slice(0, 2), [])?.id).toBe("item:b");
    expect(choosePrint(prints.slice(0, 1), [])?.id).toBe("item:a");
    expect(choosePrint([], [])).toBeNull();
  });

  it("writes the caption as the mockup does", () => {
    expect(repeatCaption("Bagru flower", { layout: "half_drop", tile_w_cm: 32 })).toBe("Bagru flower, half-drop, 32 cm");
    expect(repeatCaption("Tile", { layout: "straight", tile_w_cm: 12.25 })).toBe("Tile, straight, 12.3 cm");
  });
});

describe("paletteInputs", () => {
  it("gives the engine the project palettes and the pictures' palettes, as the mockup's select lists them", () => {
    const t = seed();
    const inputs = paletteInputs(t, studentOf(t, "aditirao"));
    const options = paletteSources({ ...inputs, projectId: MONSOON });
    expect(options[0].label).toBe("Monsoon project palette");
    expect(options.some((option) => option.label === "Swatchbook, Laterite wall after rain")).toBe(true);
    expect(options.at(-1)).toMatchObject({
      id: "manual",
      label: "Pick colors myself",
      colors: [],
    });
    expect(inputs.items.every((item) => item.kind === "image" && item.palette.length > 0)).toBe(true);
  });
});
