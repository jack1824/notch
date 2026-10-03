import { describe, expect, it } from "vitest";
import { rangeCriticInput as planToCriticInput, sampleRangeLooks } from "@/lib/range";
import { kabirContext } from "../eval/fixtures";
import { criticIntro, rangeCritic, rangeCriticInput, type RangeCriticOutput } from "./range-critic";

// Kabir's range as RangePlanner.dc.html draws it, through the Range Planner's own critic input.
const input = rangeCriticInput.parse({ ...planToCriticInput(sampleRangeLooks()), concept: "Zero waste: every piece cut from rectangles." });
const ctx = kabirContext();

/** RangePlanner.dc.html:116-119, with the plan's areas ("Zero waste" is cohesion). */
const mockup: RangeCriticOutput = {
  observations: [
    { area: "silhouette", finding: "Five of six looks end at the ankle.", looks: [1, 2, 3, 4, 6], suggestion: "Is that rhythm intentional, or could one look break it?" },
    { area: "color", finding: "Unbleached appears only in look 5.", looks: [5], suggestion: "Could it return once more so it reads as part of the story?" },
    { area: "gaps", finding: "Looks 1 to 3 have no outer layer.", looks: [1, 2, 3], suggestion: "For workwear, what would a real worker put on top?" },
    { area: "cohesion", finding: "The pattern logic is clearest in looks 2 and 4.", looks: [4, 2], suggestion: "How will the jury see it in the others?" },
  ],
  sketches_read: 0,
};

describe("range_critic", () => {
  it("reads the Range Planner's own critic input", () => {
    expect(input.looks).toHaveLength(6);
    expect(input.summary.sketches).toBe(11);
  });

  it("sends the plan, its summary, the rule checks and the concept, and asks last", () => {
    const { parts } = rangeCritic.build(input, ctx);
    const material = JSON.parse((parts[0] as { text: string }).text).material;
    expect(Object.keys(material)).toEqual(expect.arrayContaining(["looks", "summary", "checks", "concept"]));
    expect(JSON.parse((parts[1] as { text: string }).text).request).toEqual({
      task: "Read this range and write observations, most useful first.",
      looks: 6,
      student_adds: null,
    });
  });

  it("passes the mockup's observations", () => {
    expect(rangeCritic.check(mockup, input, ctx)).toEqual([]);
  });

  it("flags looks that do not exist and suggestions that are not questions", () => {
    const bad: RangeCriticOutput = { observations: [{ ...mockup.observations[0], looks: [1, 9], suggestion: "Shorten look 2." }], sketches_read: 0 };
    expect(rangeCritic.check(bad, input, ctx)).toEqual([
      "observations[0].looks has 9, which is not a look in this range (1 to 6).",
      "observations[0].suggestion must be a question for the student, ending with a question mark.",
    ]);
  });

  it("sorts and cleans the looks, and logs what it read", () => {
    const finished = rangeCritic.finish({ observations: [{ ...mockup.observations[3], looks: [4, 2, 9, 2] }], sketches_read: 5 }, input, ctx);
    expect(finished.observations[0].looks).toEqual([2, 4]);
    // Code counts the sketches it attached: none in text mode, whatever the model wrote.
    expect(finished.sketches_read).toBe(0);
    const sketch = input.sketch_item_ids[0];
    const seen = rangeCritic.finish(mockup, input, { ...ctx, pictures: [{ itemId: sketch, mime: "image/png", base64: "AAAA" }] });
    expect(seen.sketches_read).toBe(1);
    expect(rangeCritic.summary(mockup, input)).toBe("Range read: 4 observations across 6 looks");
  });

  it("opens the panel as the mockup does, naming sketches only when they were read", () => {
    expect(criticIntro(input, true)).toBe("Read your 6 looks and 11 sketches. These are observations to think about, not changes.");
    expect(criticIntro(input, false)).toBe("Read your 6 looks. These are observations to think about, not changes.");
  });
});
