import { describe, expect, it } from "vitest";
import type { CraftSourceRow } from "../types";
import { researchSuggestions } from "./suggestions";

function row(id: string, craft: string, aliases: string[] = [], status: CraftSourceRow["status"] = "live"): CraftSourceRow {
  return { id, craft, aliases, status } as CraftSourceRow;
}

const rows = [row("a", "Test resist print", ["testresist"]), row("b", "Sample weave (double)"), row("c", "Other stitch"), row("d", "Held craft", [], "held")];

describe("researchSuggestions", () => {
  it("starts from the crafts the project already names", () => {
    expect(researchSuggestions({ texts: ["A study of sample weave", "with testresist on the yoke"], rows, seed: "p1" })).toEqual([
      "Test resist print: objects with dates and makers",
      "Sample weave: techniques, and where to see them",
    ]);
  });

  it("falls back to live crafts from the list, picked by the project", () => {
    const suggestions = researchSuggestions({ texts: ["Untitled project"], rows, seed: "p2" });
    expect(suggestions).toHaveLength(2);
    expect(suggestions.join(" ")).not.toContain("Held craft");
    expect(researchSuggestions({ texts: [], rows, seed: "p2" })).toEqual(suggestions);
  });

  it("asks two things about the only craft there is, and nothing without a list", () => {
    expect(researchSuggestions({ texts: [], rows: [rows[0]], seed: "x" })).toEqual([
      "Test resist print: objects with dates and makers",
      "Test resist print: techniques, and where to see them",
    ]);
    expect(researchSuggestions({ texts: ["anything"], rows: [], seed: "x" })).toEqual([]);
  });
});
