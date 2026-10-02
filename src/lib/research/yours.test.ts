import { describe, expect, it } from "vitest";
import { buildSeed } from "../store/seed";
import { matchYourItems } from "./yours";
import { plan } from "./test-fixtures";

describe("matchYourItems", () => {
  it("finds the student's own items that use the plan's words, by code, with their stored picture", () => {
    const t = buildSeed();
    const owner = t.profiles[0];
    const items = t.items.filter((item) => item.owner_id === owner.id);
    const tagged = items.find((item) => item.tags.length > 0);
    expect(tagged).toBeDefined();
    const word = tagged!.tags[0];
    const found = matchYourItems(items, plan({ mustTerms: [word], expandTerms: [] }));
    expect(found.some((card) => card.itemId === tagged!.id)).toBe(true);
    expect(found.length).toBeLessThanOrEqual(6);
    expect(matchYourItems(items, plan({ mustTerms: ["zzzz-not-a-word"], expandTerms: [] }))).toEqual([]);
  });
});
