import { describe, expect, it } from "vitest";
import { ADITI_ITEMS, ADITI_NOTES, aditiContext } from "../eval/fixtures";
import { provocations, provocationsInput, type ProvocationsOutput } from "./provocations";

const ctx = aditiContext();
const input = provocationsInput.parse({
  stage: { key: "mood", label: "Mood and color" },
  notes: ADITI_NOTES.slice(2, 3),
  palette: ["Madder red", "Laterite", "Indigo", "Raw khadi"],
});

const five = (over: Partial<ProvocationsOutput["provocations"][number]> = {}): ProvocationsOutput => ({
  provocations: [
    { type: "question", text: "What if the laterite wall set the value range, not the hue?", grounded_in: [ADITI_ITEMS.lateriteWall.id] },
    { type: "constraint", text: "Try one week with only two of the four dyes.", grounded_in: ["mood"] },
    { type: "combination", text: "Put the kolam's dot grid under the Bagru flower.", grounded_in: [ADITI_ITEMS.kolamThreshold.id, ADITI_ITEMS.bagruBlock.id] },
    { type: "reversal", text: "What if the print faded on purpose, the way madder does after three washes?", grounded_in: [ADITI_ITEMS.madderTest.id] },
    { type: "question", text: "Which of your references holds the grey sky?", grounded_in: [], ...over },
  ],
});

describe("provocations", () => {
  it("sends the stage and focus in the request, her material before it", () => {
    const { parts } = provocations.build(provocationsInput.parse({ ...input, focus: "push the palette" }), ctx);
    const material = JSON.parse((parts[0] as { text: string }).text).material;
    expect(material.palette).toEqual(["Madder red", "Laterite", "Indigo", "Raw khadi"]);
    expect(material.items).toHaveLength(ctx.items.length);
    expect(JSON.parse((parts[1] as { text: string }).text).request).toEqual({
      task: "Write 5 to 8 provocations for this stage.",
      stage: { key: "mood", label: "Mood and color" },
      focus: "push the palette",
    });
  });

  it("passes a grounded mix", () => {
    expect(provocations.check(five(), input, ctx)).toEqual([]);
  });

  it("wants a mix of types, questions that end in a question mark, real ids and grounding", () => {
    const flat: ProvocationsOutput = {
      provocations: five().provocations.map((p) => ({ ...p, type: "question" as const, text: p.text.replace(/\?$/, "."), grounded_in: ["item-gone"] })),
    };
    const issues = provocations.check(flat, input, ctx);
    expect(issues[0]).toBe("Mix the types: use at least two of question, constraint, combination and reversal.");
    expect(issues).toContain("provocations[0] is a question: end it with a question mark.");
    expect(issues).toContain("provocations[0].grounded_in has item-gone, which is not an item id or note ref in material.");
    expect(issues.at(-1)).toBe("Ground at least half of the provocations in the student's references or notes (grounded_in).");
  });

  it("does not ask for grounding when there is nothing to ground in", () => {
    const bare = provocationsInput.parse({ stage: { key: "mood", label: "Mood and color" } });
    const generic = { provocations: five().provocations.map((p) => ({ ...p, grounded_in: [] })) };
    expect(provocations.check(generic, bare, aditiContext({ items: [] }))).toEqual([]);
  });

  it("drops unknown ids and repeats, and logs the count for the stage", () => {
    const finished = provocations.finish(
      { provocations: [...five().provocations, { ...five().provocations[0], grounded_in: ["item-gone"] }] },
      input,
      ctx,
    );
    expect(finished.provocations).toHaveLength(5);
    expect(provocations.summary(finished, input)).toBe("5 provocations for Mood and color");
  });
});
