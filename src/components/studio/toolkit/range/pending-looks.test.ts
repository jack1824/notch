import { describe, expect, it } from "vitest";
import { addLook, moveLook, removeLook } from "@/lib/range/looks";
import { sampleRangeLooks } from "@/lib/range/sample";
import { agreedRemovals, composeSteps, keepSavedLooks, pendingSave, type LookStep } from "./pending-looks";

// The Range Planner's unsaved look moves, composed against the plan as last saved, and the
// looks put back when the store keeps them for their fittings.

const step = (renumbering: LookStep["renumbering"], agreed: number[] = []): LookStep => ({ renumbering, agreed });

describe("composeSteps", () => {
  it("passes one removal through as it is", () => {
    const { renumbering } = removeLook(sampleRangeLooks(), 2);
    expect(composeSteps([step(renumbering)], 6)).toEqual([
      { from: 2, to: null },
      { from: 3, to: 2 },
      { from: 4, to: 3 },
      { from: 5, to: 4 },
      { from: 6, to: 5 },
    ]);
  });

  it("follows a removal and then a move to where each saved look is now", () => {
    const looks = sampleRangeLooks();
    const first = removeLook(looks, 2); // 1, 3, 4, 5, 6
    const second = moveLook(first.looks, 4, 1); // old 5 first: 5, 1, 3, 4, 6
    expect(second.looks[0]).toBe(looks[4]);
    expect(composeSteps([step(first.renumbering), step(second.renumbering)], 6)).toEqual([
      { from: 1, to: 2 },
      { from: 2, to: null },
      { from: 5, to: 1 },
      { from: 6, to: 5 },
    ]);
  });

  it("leaves out looks added since the save, and a look added then removed changes nothing", () => {
    const looks = addLook(sampleRangeLooks()); // 7 looks, the seventh unsaved
    const removed = removeLook(looks, 7);
    expect(composeSteps([step(removed.renumbering)], 6)).toEqual([]);
  });

  it("gives nothing when the looks only moved back", () => {
    const looks = sampleRangeLooks();
    const there = moveLook(looks, 1, 3);
    const back = moveLook(there.looks, 3, 1);
    expect(back.looks).toEqual(looks);
    expect(composeSteps([step(there.renumbering), step(back.renumbering)], 6)).toEqual([]);
  });
});

describe("agreedRemovals and pendingSave", () => {
  it("names, by saved number, only the removed looks whose fittings the student agreed to delete", () => {
    const looks = sampleRangeLooks();
    const first = removeLook(looks, 2); // agreed: saved look 2
    const second = removeLook(first.looks, 4); // saved look 5, not asked
    const steps = [step(first.renumbering, [2]), step(second.renumbering)];
    expect(agreedRemovals(steps, 6)).toEqual([2]);
    expect(pendingSave(steps, 6)).toEqual({
      sent: 2,
      renumbering: [
        { from: 2, to: null },
        { from: 3, to: 2 },
        { from: 4, to: 3 },
        { from: 5, to: null },
        { from: 6, to: 4 },
      ],
      removeFittingsFor: [2],
    });
    expect(pendingSave([], 6)).toEqual({ sent: 0, renumbering: [], removeFittingsFor: [] });
  });

  it("ignores an agreement on a look that was only moved", () => {
    const moved = moveLook(sampleRangeLooks(), 1, 3);
    expect(agreedRemovals([step(moved.renumbering, [1])], 6)).toEqual([]);
  });
});

describe("keepSavedLooks", () => {
  it("puts a removed look back where it was, as saved, and the save renumbers nothing", () => {
    const saved = sampleRangeLooks();
    const removed = removeLook(saved, 5);
    const kept = keepSavedLooks(removed.looks, saved, [step(removed.renumbering)], [5]);
    expect(kept.looks).toEqual(saved);
    expect(kept.steps).toEqual([]);
    expect(kept.kept).toEqual([5]);
  });

  it("keeps the edits and moves made since, and the other removals with their agreement", () => {
    const saved = sampleRangeLooks();
    const first = removeLook(saved, 2); // agreed
    const second = removeLook(first.looks, 4); // saved look 5, kept by the store
    const third = moveLook(second.looks, 4, 1); // saved look 6 first: 6, 1, 3, 4
    const edited = third.looks.map((look, index) => (index === 1 ? { ...look, name: "Test edit" } : look));
    const steps = [step(first.renumbering, [2]), step(second.renumbering), step(third.renumbering)];
    const kept = keepSavedLooks(edited, saved, steps, [5]);
    // Saved look 5 goes back at 5 (after 6, 1, 3, 4).
    expect(kept.looks).toEqual([saved[5], edited[1], saved[2], saved[3], saved[4]]);
    expect(kept.looks[1].name).toBe("Test edit");
    expect(kept.kept).toEqual([5]);
    expect(kept.steps).toEqual([
      {
        renumbering: [
          { from: 1, to: 2 },
          { from: 2, to: null },
          { from: 6, to: 1 },
        ],
        agreed: [2],
      },
    ]);
    expect(pendingSave(kept.steps, 6).removeFittingsFor).toEqual([2]);
  });

  it("puts a look back at the end when the plan is shorter now", () => {
    const saved = sampleRangeLooks();
    let looks = saved;
    const steps: LookStep[] = [];
    for (const no of [6, 5, 4]) {
      const removed = removeLook(looks, no);
      steps.push(step(removed.renumbering));
      looks = removed.looks;
    }
    const kept = keepSavedLooks(looks, saved, steps, [6]);
    expect(kept.looks).toHaveLength(4);
    expect(kept.looks[3]).toBe(saved[5]);
    expect(kept.kept).toEqual([4]);
    expect(composeSteps(kept.steps, 6)).toEqual([
      { from: 4, to: null },
      { from: 5, to: null },
      { from: 6, to: 4 },
    ]);
  });

  it("changes nothing when the look is still in the plan", () => {
    const saved = sampleRangeLooks();
    const moved = moveLook(saved, 1, 2);
    const kept = keepSavedLooks(moved.looks, saved, [step(moved.renumbering)], [1]);
    expect(kept).toEqual({ looks: moved.looks, steps: [step(moved.renumbering)], kept: [] });
  });
});
