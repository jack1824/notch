import { describe, expect, it } from "vitest";
import { FASHION_DESIGN_STAGES, GENERAL_STAGES, TEXTILE_DESIGN_STAGES } from "./disciplines";
import { widestLine } from "./label-lines";

describe("widestLine", () => {
  it("keeps a one-word label whole", () => {
    expect(widestLine("Brief")).toBe("Brief");
    expect(widestLine("Application")).toBe("Application");
  });

  it("returns the longer line of the most even split", () => {
    expect(widestLine("Repeats, colorways and weaves")).toBe("Repeats, colorways");
    expect(widestLine("Research and craft study")).toBe("Research and");
    expect(widestLine("Pattern, toile and fit")).toBe("toile and fit");
    expect(widestLine("Final collection")).toBe("collection");
  });

  it("ignores extra spaces", () => {
    expect(widestLine("  Mood   and color ")).toBe("Mood and");
    expect(widestLine("")).toBe("");
  });

  it("caps a label too long for two short lines", () => {
    const line = widestLine("A long custom stage about the second visit to the weaving cluster in Chanderi");
    expect(line.length).toBeLessThanOrEqual(24);
  });

  it("gives every template label a line no longer than its longest two-line split", () => {
    for (const stage of [...FASHION_DESIGN_STAGES, ...TEXTILE_DESIGN_STAGES, ...GENERAL_STAGES]) {
      const line = widestLine(stage.label);
      expect(stage.label).toContain(line);
      expect(line.length).toBeLessThanOrEqual(18);
    }
  });
});
