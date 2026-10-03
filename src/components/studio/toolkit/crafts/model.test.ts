import { describe, expect, it } from "vitest";
import { craftChecks, MEANING_NOT_SHARED, newArtisan, newCraftDoc, newMotif, newStep } from "@/lib/crafts";
import {
  fieldId,
  fieldsOf,
  focusIndexAfterRemove,
  leftOutRoles,
  meaningNotShared,
  meaningsLine,
  photoCount,
  portfolioLines,
  removeAt,
  stepHasContent,
  tabOf,
  updateAt,
  worstLevel,
} from "./model";

// The craft study page's helpers: what a save sends, list edits, where a check points, and
// the public-safe line about artisans without consent.

const doc = () => newCraftDoc({ id: "d", owner_id: "o", project_id: "p", created_at: "2026-10-03T10:00:00Z" });

describe("craft study helpers", () => {
  it("sends the cursor to the item that took the removed one's place", () => {
    expect(focusIndexAfterRemove(0, 2)).toBe(0);
    expect(focusIndexAfterRemove(1, 2)).toBe(1);
    // The last one went: the one before it.
    expect(focusIndexAfterRemove(2, 2)).toBe(1);
    // The list is empty: the add button.
    expect(focusIndexAfterRemove(0, 0)).toBeNull();
  });

  it("sends only the fields the page edits", () => {
    expect(Object.keys(fieldsOf(doc())).sort()).toEqual(
      ["artisans", "cluster", "craft", "interventions", "motifs", "region", "steps", "tools", "visited_on"].sort(),
    );
  });

  it("edits lists without touching the original", () => {
    const list = [newStep("a"), newStep("b")];
    expect(updateAt(list, 1, { notes: "x" })[1]).toEqual({ title: "b", notes: "x", photo_item_ids: [] });
    expect(list[1].notes).toBe("");
    expect(removeAt(list, 0).map((step) => step.title)).toEqual(["b"]);
  });

  it("points a check at its control and tab", () => {
    expect(fieldId("steps.1.notes")).toBe("craft-steps-1-notes");
    expect(fieldId("visited_on")).toBe("craft-visited_on");
    expect(tabOf("details")).toBeNull();
    expect(tabOf("motifs")).toBe("motifs");
  });

  it("takes the worst level of the checks", () => {
    expect(worstLevel([])).toBe("ok");
    expect(worstLevel([{ level: "info" }])).toBe("info");
    expect(worstLevel([{ level: "info" }, { level: "warning" }])).toBe("warning");
    expect(worstLevel(craftChecks(doc()))).toBe("error");
  });

  it("names artisans without consent by role only", () => {
    const artisans = [
      { ...newArtisan(), name: "Ramesh Chhipa", role: "Block carver" },
      { ...newArtisan(), name: "[Artisan name]", role: "" },
      { ...newArtisan(), name: "Sita", role: "Dyer", consent: true, credit_as: "Sita, Bagru" },
    ];
    expect(leftOutRoles({ artisans })).toEqual(["Block carver", "An artisan"]);
    expect(leftOutRoles({ artisans }).join(" ")).not.toContain("Ramesh");
  });

  it("counts the meanings written, never the placeholders", () => {
    const motifs = [
      { ...newMotif(), meaning_as_told: "[as told by the artisan]" },
      { ...newMotif(), meaning_as_told: MEANING_NOT_SHARED },
      newMotif(),
    ];
    expect(meaningsLine({ motifs })).toEqual({ written: 1, total: 3 });
    expect(meaningNotShared(` ${MEANING_NOT_SHARED} `)).toBe(true);
  });

  it("knows when a step holds something", () => {
    expect(stepHasContent(newStep())).toBe(false);
    expect(stepHasContent({ ...newStep(), photo_item_ids: ["i"] })).toBe(true);
    expect(photoCount(1)).toBe("1 photo");
    expect(photoCount(3)).toBe("3 photos");
  });
});

describe("portfolioLines", () => {
  const project = { title: "Kolam", published: true };

  it("says what stops the chapter, or that it shows", () => {
    expect(portfolioLines({ added: false, ready: true, project, consented: 1 })[0]).toMatch(/^Not on your portfolio page/);
    expect(portfolioLines({ added: false, ready: false, project, consented: 1 })[0]).toMatch(/^Fix what the check lists/);
    expect(portfolioLines({ added: true, ready: false, project, consented: 1 })[0]).toMatch(/hidden until you fix/);
    expect(portfolioLines({ added: true, ready: true, project, consented: 1 })).toEqual([
      "On your portfolio page, as a chapter after the research chapter of Kolam.",
    ]);
    expect(portfolioLines({ added: true, ready: true, project: { ...project, published: false }, consented: 1 })[0]).toBe(
      "Added to your portfolio page. It shows once you publish Kolam.",
    );
  });

  it("says when the chapter names no one, and when there is no page at all", () => {
    expect(portfolioLines({ added: true, ready: true, project, consented: 0 })[1]).toMatch(/names no one/);
    expect(portfolioLines({ added: true, ready: true, project: null, consented: 2 })).toEqual([
      "This study has no project, so there is no portfolio page to show it on.",
    ]);
  });
});
