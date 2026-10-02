import { describe, expect, it } from "vitest";
import { DOMINANT_SHARE, rangeChecks, stripFlags, type RangeFlag } from "./checks";
import { addLook, emptyCell, emptyLook, setCell } from "./looks";
import { sampleRangeLooks } from "./sample";
import { lengthLine, summarizeRange } from "./summary";
import type { GarmentLength, GarmentSlot, RangeLook } from "./types";

const INDIGO = { name: "Indigo", hex: "#2E3A87" };
const RUST = { name: "Rust thread", hex: "#9A4A26" };

/** Looks from rows of [slot, length] pieces, each in indigo denim. */
function build(rows: [GarmentSlot, GarmentLength | null][][]): RangeLook[] {
  let looks: RangeLook[] = rows.map(() => emptyLook());
  rows.forEach((row, index) => {
    for (const [slot, length] of row) {
      looks = setCell(looks, index + 1, slot, { ...emptyCell(), category: slot, length, color: INDIGO, fabric: "Denim" });
    }
  });
  return looks;
}

const messages = (flags: RangeFlag[]) => flags.map((flag) => flag.message);

describe("rangeChecks on the mockup's grid", () => {
  const flags = rangeChecks(sampleRangeLooks());

  it("flags the silhouette, the outerwear gap, the single-look color and the accent accessories", () => {
    expect(flags).toEqual([
      {
        id: "length-all:ankle",
        area: "silhouette",
        level: "warning",
        message: "All looks end at the ankle",
        detail: "All 6 looks end at the ankle. If that rhythm is not intended, change the length in one look.",
        looks: [1, 2, 3, 4, 5, 6],
      },
      {
        id: "layer-gap:outerwear:1,2,3",
        area: "gaps",
        level: "warning",
        // RangePlanner.dc.html:58
        message: "No outerwear in looks 1 to 3",
        detail: "Looks 1 to 3 have no outerwear while looks 4 to 6 have one. Add one, or keep them as they are on purpose.",
        looks: [1, 2, 3],
      },
      {
        id: "color-single:#E8E4D8:5",
        area: "color",
        level: "note",
        // The critic's color observation (:117).
        message: "Unbleached appears only in look 5",
        detail: "Use it in another look so it reads as part of the story, or keep it as an accent.",
        looks: [5],
      },
      {
        // A note for the critic panel only; the mockup's strip shows no accessory flag.
        id: "layer-gap:accessory:1,3,4,5",
        area: "gaps",
        level: "note",
        message: "Accessories only in looks 2 and 6",
        detail: "Only looks 2 and 6 have an accessory. Add one to more looks if it is part of the story, or keep it as an accent.",
        looks: [1, 3, 4, 5],
      },
    ]);
  });

  it("puts warnings in the strip's columns and leaves notes for the critic panel", () => {
    const strip = stripFlags(flags);
    expect(messages(strip.lengths)).toEqual(["All looks end at the ankle"]);
    expect(strip.colors).toEqual([]);
    expect(messages(strip.pieces)).toEqual(["No outerwear in looks 1 to 3"]);
  });

  it("says how many looks end at the ankle when one look breaks the rhythm (:56, :116)", () => {
    // Without the wide trouser under it, look 3's apron dress ends at the knee.
    const looks = setCell(sampleRangeLooks(), 3, "bottom", null);
    const [silhouette] = rangeChecks(looks);
    expect(silhouette).toMatchObject({
      id: "length-dominant:ankle",
      message: "5 of 6 looks end at the ankle",
      detail: "5 of 6 looks end at the ankle. If that rhythm is not intended, change the length in one look.",
      looks: [1, 2, 4, 5, 6],
    });
  });

  it("never contradicts the Lengths line above it in the strip", () => {
    // The Lengths line counts pieces, where Hip leads; the flag counts looks, where Ankle
    // leads. The mockup's "Ankle dominates" (:56) would read as wrong under "Hip 7".
    const looks = setCell(sampleRangeLooks(), 3, "bottom", null);
    expect(lengthLine(summarizeRange(looks))).toBe("Hip 7  |  Knee 1  |  Ankle 5");
    const [flag] = stripFlags(rangeChecks(looks)).lengths;
    expect(flag.message).toBe("5 of 6 looks end at the ankle");
    for (const variant of [sampleRangeLooks(), looks]) {
      for (const entry of stripFlags(rangeChecks(variant)).lengths) {
        expect(entry.message).toMatch(/looks end at/);
        expect(entry.message).not.toMatch(/dominates/);
      }
    }
  });
});

describe("silhouette", () => {
  it("names the plan's 'all midi'", () => {
    const looks = build([[["dress", "midi"]], [["dress", "midi"]], [["bottom", "midi"], ["top", "crop"]]]);
    expect(messages(rangeChecks(looks))).toContain("All looks end at midi length");
  });

  it("flags at 70% and not below", () => {
    const at = build([...Array(7).fill([["bottom", "ankle"]]), ...Array(3).fill([["bottom", "knee"]])]);
    expect(7 / 10).toBeGreaterThanOrEqual(DOMINANT_SHARE);
    expect(messages(rangeChecks(at))).toContain("7 of 10 looks end at the ankle");
    const below = build([...Array(6).fill([["bottom", "ankle"]]), ...Array(4).fill([["bottom", "knee"]])]);
    expect(rangeChecks(below).filter((flag) => flag.area === "silhouette")).toEqual([]);
  });

  it("counts only the looks with a length", () => {
    const looks = build([
      [["bottom", "ankle"]],
      [["bottom", "ankle"]],
      [["bottom", "ankle"]],
      [["bottom", "ankle"]],
      [["bottom", "floor"]],
      [["accessory", null]],
    ]);
    const silhouette = rangeChecks(looks).find((flag) => flag.area === "silhouette" && flag.level === "warning");
    expect(silhouette?.message).toBe("4 of 5 looks with a length end at the ankle");
    expect(silhouette?.detail).toBe(
      "4 of 5 looks with a length end at the ankle. If that rhythm is not intended, change the length in one look.",
    );
  });

  it("waits for three looks", () => {
    const looks = build([[["bottom", "ankle"]], [["bottom", "ankle"]]]);
    expect(rangeChecks(looks).filter((flag) => flag.level === "warning")).toEqual([]);
  });
});

describe("color", () => {
  it("flags a color on 70% of the pieces or more, as the plan's example", () => {
    let looks = build([[["top", "hip"], ["bottom", "ankle"]], [["top", "hip"], ["bottom", "ankle"]], [["dress", "knee"]]]);
    looks = setCell(looks, 3, "accessory", { ...emptyCell(), category: "Bag", color: RUST, fabric: "Offcuts" });
    const flag = rangeChecks(looks).find((entry) => entry.id.startsWith("color-dominant"));
    expect(flag).toEqual({
      id: "color-dominant:#2E3A87",
      area: "color",
      level: "warning",
      message: "Indigo is 83% of the range",
      detail: "Indigo is on 5 of 6 colored pieces. For more contrast, bring another palette color into a few looks.",
      looks: [1, 2, 3],
    });
  });

  it("flags from 70% as the strip shows it, and not at 60%", () => {
    const tenPieces = (indigo: number) => {
      let looks = build(Array.from({ length: 10 }, () => [["bottom", "ankle"]] as [GarmentSlot, GarmentLength][]));
      for (let no = indigo + 1; no <= 10; no++) {
        looks = setCell(looks, no, "bottom", { ...emptyCell(), category: "Pant", length: "ankle", color: RUST, fabric: "Denim" });
      }
      return rangeChecks(looks).filter((flag) => flag.id.startsWith("color-dominant"));
    };
    expect(tenPieces(7).map((flag) => flag.message)).toEqual(["Indigo is 70% of the range"]);
    expect(tenPieces(6)).toEqual([]);
  });

  it("does not flag a balanced range", () => {
    const flags = rangeChecks(sampleRangeLooks());
    expect(flags.some((flag) => flag.id.startsWith("color-dominant"))).toBe(false);
  });
});

describe("gaps", () => {
  it("flags empty looks once the plan has pieces", () => {
    const looks = addLook(addLook(sampleRangeLooks()));
    const [empty] = rangeChecks(looks);
    expect(empty).toMatchObject({
      id: "empty-looks:7,8",
      message: "Looks 7 and 8 are empty",
      detail: "Add pieces to looks 7 and 8, or remove them.",
      looks: [7, 8],
    });
    const one = rangeChecks(addLook(sampleRangeLooks()))[0];
    expect(one.message).toBe("Look 7 is empty");
    expect(one.id).toBe("empty-looks:7");
    expect(one.detail).toBe("Add pieces to look 7, or remove it.");
  });

  it("says nothing about an untouched plan", () => {
    expect(rangeChecks([])).toEqual([]);
    expect(rangeChecks([emptyLook(), emptyLook(), emptyLook()])).toEqual([]);
  });

  it("flags a range with no outerwear, and notes one with no accessories", () => {
    const looks = build([[["top", "hip"], ["bottom", "ankle"]], [["dress", "knee"]], [["top", "crop"], ["bottom", "midi"]]]);
    const flags = rangeChecks(looks);
    expect(flags.find((flag) => flag.id === "layer-none:outerwear")).toMatchObject({
      level: "warning",
      message: "No outerwear",
      detail: "None of the looks has an outer layer. Add one where it fits the story, or leave it out on purpose.",
      looks: [1, 2, 3],
    });
    expect(flags.find((flag) => flag.id === "layer-none:accessory")).toMatchObject({ level: "note", message: "No accessories" });
  });

  it("notes accessory gaps for the critic panel, never in the strip", () => {
    const looks = build([
      [["dress", "knee"], ["accessory", null], ["outerwear", "hip"]],
      [["dress", "knee"], ["accessory", null], ["outerwear", "hip"]],
      [["dress", "knee"], ["accessory", null], ["outerwear", "hip"]],
      [["dress", "knee"], ["outerwear", "hip"]],
    ]);
    const flags = rangeChecks(looks);
    expect(flags.find((flag) => flag.id === "layer-gap:accessory:4")).toMatchObject({
      level: "note",
      message: "No accessory in look 4",
      detail: "Look 4 has no accessory while looks 1 to 3 have one. Add one, or keep it as it is on purpose.",
      looks: [4],
    });
    expect(stripFlags(flags).pieces).toEqual([]);
  });

  it("names where a layer is when few looks have it", () => {
    let looks = sampleRangeLooks();
    looks = setCell(looks, 4, "outerwear", null);
    looks = setCell(looks, 6, "outerwear", null);
    expect(stripFlags(rangeChecks(looks)).pieces).toEqual([
      {
        id: "layer-gap:outerwear:1,2,3,4,6",
        area: "gaps",
        level: "warning",
        message: "Outerwear only in look 5",
        detail: "Only look 5 has an outer layer. Add one to more looks if it is part of the story, or keep it as an accent.",
        looks: [1, 2, 3, 4, 6],
      },
    ]);
  });

  it("never clears the outerwear warning as outerwear is taken away", () => {
    // From every look with outerwear down to none: the warning stays in the strip and the
    // looks it names only grow, so removing a coat can never make the range look better.
    let looks = sampleRangeLooks();
    for (const no of [1, 2, 3]) looks = setCell(looks, no, "outerwear", { ...emptyCell(), category: "Coat", length: "hip" });
    expect(stripFlags(rangeChecks(looks)).pieces).toEqual([]);

    const steps: { message: string; looks: number[] }[] = [];
    for (const no of [1, 2, 3, 4, 5, 6]) {
      looks = setCell(looks, no, "outerwear", null);
      const gaps = stripFlags(rangeChecks(looks)).pieces;
      expect(gaps).toHaveLength(1);
      steps.push({ message: gaps[0].message, looks: gaps[0].looks });
    }
    expect(steps.map((step) => step.message)).toEqual([
      "No outerwear in look 1",
      "No outerwear in looks 1 and 2",
      "No outerwear in looks 1 to 3",
      "Outerwear only in looks 5 and 6",
      "Outerwear only in look 6",
      "No outerwear",
    ]);
    steps.forEach((step, index) => {
      if (index > 0) expect(step.looks).toEqual(expect.arrayContaining(steps[index - 1].looks));
      expect(step.looks).toHaveLength(index + 1);
    });
  });

  it("does the same for accessories, as notes", () => {
    let looks = sampleRangeLooks();
    const counts: number[] = [];
    for (const no of [2, 6]) {
      looks = setCell(looks, no, "accessory", null);
      const note = rangeChecks(looks).find((flag) => flag.id.startsWith("layer-") && flag.id.includes("accessory"));
      expect(note?.level).toBe("note");
      counts.push(note?.looks.length ?? 0);
    }
    expect(counts).toEqual([5, 6]);
  });
});

describe("missing data", () => {
  it("notes pieces without a length, color or fabric", () => {
    let looks = sampleRangeLooks();
    looks = setCell(looks, 2, "top", { ...emptyCell(), category: "Work tunic" });
    looks = setCell(looks, 4, "top", { ...emptyCell(), category: "Boxy shirt", length: "hip" });
    const notes = rangeChecks(looks).filter((flag) => flag.id.startsWith("missing:"));
    expect(notes).toEqual([
      {
        id: "missing:length:2",
        area: "silhouette",
        level: "note",
        message: "1 piece has no length yet",
        detail: "Set the length for the piece in look 2 so the length balance counts it.",
        looks: [2],
      },
      {
        id: "missing:color:2,4",
        area: "color",
        level: "note",
        message: "2 pieces have no color yet",
        detail: "Pick a palette color for the pieces in looks 2 and 4 so the color balance counts them.",
        looks: [2, 4],
      },
      {
        id: "missing:fabric:2,4",
        area: "fabric",
        level: "note",
        message: "2 pieces have no fabric yet",
        detail: "Pick a fabric from your materials for the pieces in looks 2 and 4 so the fabric spread counts them.",
        looks: [2, 4],
      },
    ]);
  });
});

describe("flag ids", () => {
  const ids = (looks: RangeLook[]) => rangeChecks(looks).map((flag) => flag.id);

  it("stay the same for the same finding, so a dismissal holds", () => {
    expect(ids(sampleRangeLooks())).toEqual(ids(sampleRangeLooks()));
  });

  it("change when a gap moves to other looks, so a dismissal never hides a new one", () => {
    const before = rangeChecks(sampleRangeLooks()).find((flag) => flag.id.startsWith("layer-gap:outerwear"));
    const fixedOne = setCell(sampleRangeLooks(), 1, "outerwear", { ...emptyCell(), category: "Coat", length: "hip" });
    const after = rangeChecks(fixedOne).find((flag) => flag.id.startsWith("layer-gap:outerwear"));
    expect(before?.message).toBe("No outerwear in looks 1 to 3");
    expect(after?.message).toBe("No outerwear in looks 2 and 3");
    expect(after?.id).toBe("layer-gap:outerwear:2,3");
    expect(after?.id).not.toBe(before?.id);

    const oneEmpty = rangeChecks(addLook(sampleRangeLooks()))[0].id;
    const twoEmpty = rangeChecks(addLook(addLook(sampleRangeLooks())))[0].id;
    expect(oneEmpty).not.toBe(twoEmpty);
  });

  it("stay the same for a finding about the whole range while it holds", () => {
    // Ankle still leads when look 3 breaks the rhythm; the dominance is the same finding.
    const fiveOfSix = setCell(sampleRangeLooks(), 3, "bottom", null);
    const sixOfSeven = addLook(fiveOfSix);
    const withSeventh = setCell(sixOfSeven, 7, "bottom", { ...emptyCell(), category: "Pant", length: "ankle" });
    const silhouette = (looks: RangeLook[]) => rangeChecks(looks).find((flag) => flag.area === "silhouette")?.id;
    expect(silhouette(fiveOfSix)).toBe("length-dominant:ankle");
    expect(silhouette(withSeventh)).toBe("length-dominant:ankle");
  });
});

describe("copy", () => {
  it("uses no em dashes and starts every message with a capital", () => {
    let looks = addLook(sampleRangeLooks());
    looks = setCell(looks, 1, "top", { ...emptyCell(), category: "x" });
    for (const flag of rangeChecks(looks)) {
      expect(flag.message + flag.detail).not.toMatch(/—/);
      expect(flag.message.charAt(0)).toBe(flag.message.charAt(0).toUpperCase());
      expect(flag.detail.endsWith(".")).toBe(true);
    }
  });
});
