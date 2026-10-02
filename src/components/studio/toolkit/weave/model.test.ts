import { describe, expect, it } from "vitest";
import { checkFloats, drawdown, floatCells, presetDraft, toggleThreading } from "@/lib/weave";
import {
  cellRuns,
  HISTORY_LIMIT,
  pickPreset,
  pngFileName,
  previewSize,
  record,
  redo,
  snapshotOf,
  startHistory,
  undo,
  wovenSize,
  zoomStep,
} from "./model";

// The Weave Draft Studio's editor state: picking a weave, undo, the zoom steps and the panes'
// figures.

describe("pickPreset", () => {
  it("lets an untouched name follow the weave and keeps the student's own", () => {
    const twill = presetDraft("twill22");
    expect(pickPreset(twill, "plain")).toMatchObject({ name: "Plain weave", shafts: 4, treadles: 2 });
    expect(pickPreset({ ...twill, name: "" }, "satin5").name).toBe("5-end satin");
    const named = { ...twill, name: "Kora 2/2 twill, madder stripe" };
    expect(pickPreset(named, "plain")).toMatchObject({ name: "Kora 2/2 twill, madder stripe", treadles: 2 });
    // Colors and densities stay with the draft.
    expect(pickPreset({ ...named, epi: 44 }, "basket")).toMatchObject({ epi: 44, warp_colors: twill.warp_colors });
  });

  it("keeps a changed weave's name when the student picks another", () => {
    const changed = toggleThreading(presetDraft("twill22"), 0, 0);
    expect(pickPreset(changed, "plain").name).toBe("2/2 twill");
  });
});

describe("history", () => {
  it("undoes and redoes, and a new change clears what was undone", () => {
    let h = startHistory("a");
    h = record(h, "b");
    h = record(h, "c");
    h = undo(h);
    expect(h.present).toBe("b");
    h = redo(h);
    expect(h.present).toBe("c");
    h = undo(undo(h));
    expect(h.present).toBe("a");
    expect(undo(h)).toBe(h);
    h = record(h, "d");
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
    expect(record(h, h.present)).toBe(h);
  });

  it("keeps the last steps only", () => {
    let h = startHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 10; i++) h = record(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]).toBe(10);
  });
});

describe("figures", () => {
  it("tells a change from a save, ignoring spaces around the name", () => {
    const draft = presetDraft("twill22");
    expect(snapshotOf({ ...draft, name: " 2/2 twill " })).toBe(snapshotOf(draft));
    expect(snapshotOf({ ...draft, epi: 41 })).not.toBe(snapshotOf(draft));
  });

  it("steps the zoom through its sizes", () => {
    expect(zoomStep(13, 1)).toBe(16);
    expect(zoomStep(13, -1)).toBe(10);
    expect(zoomStep(8, -1)).toBe(8);
    expect(zoomStep(24, 1)).toBe(24);
    expect(zoomStep(9, 1)).toBe(10);
    expect(zoomStep(9, -1)).toBe(8);
  });

  it("gives the woven size at the draft's density", () => {
    expect(wovenSize(presetDraft("twill22"))).toBe("1.5 x 1.7 cm");
    expect(wovenSize({ ...presetDraft("twill22"), epi: 24, ppi: 24 })).toBe("2.5 x 2.5 cm");
  });

  it("names the exports after the draft", () => {
    expect(pngFileName("Kora 2/2 twill", "drawdown")).toBe("kora-2-2-twill-drawdown.png");
    expect(pngFileName("", "full")).toBe("weave-draft-full-draft.png");
  });

  it("fits the preview in its box", () => {
    expect(previewSize(24, 24)).toEqual({ width: 280, height: 280 });
    expect(previewSize(40, 20)).toEqual({ width: 280, height: 140 });
    expect(previewSize(10, 40)).toEqual({ width: 70, height: 280 });
  });

  it("outlines a float as one rectangle per unbroken run", () => {
    const loose = toggleThreading(presetDraft("plain"), 3, 3);
    const check = checkFloats(drawdown(loose));
    expect(check.worst?.unbound).toBe(true);
    const cells = floatCells(check.worst!, 24, 24);
    expect(cellRuns(cells)).toEqual([{ end: 3, pick: 0, ends: 1, picks: 24 }]);
    expect(
      cellRuns([
        [2, 5],
        [3, 5],
        [4, 5],
        [0, 5],
      ]),
    ).toEqual([
      { end: 2, pick: 5, ends: 3, picks: 1 },
      { end: 0, pick: 5, ends: 1, picks: 1 },
    ]);
  });
});
