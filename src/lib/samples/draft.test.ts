import { describe, expect, it } from "vitest";
import { cleanSampleDraft, cleanTags, newRecipeRow, newSampleDraft, sampleFromWeave, sampleIssues } from "./draft";
import type { RecipeRow, SampleTechnique } from "./types";

const row = (fields: Partial<RecipeRow>): RecipeRow => ({ ...newRecipeRow(), ...fields });

describe("newSampleDraft", () => {
  it("starts empty with only a technique, and saves as it is", () => {
    const draft = newSampleDraft();
    expect(draft).toMatchObject({ technique: "woven", project_id: null, stage: null, photo_item_ids: [], recipe: [], tags: [] });
    expect(sampleIssues(draft)).toEqual([]);
    expect(newSampleDraft({ technique: "dyed", fibre: "Silk" })).toMatchObject({ technique: "dyed", fibre: "Silk" });
  });
});

describe("cleanSampleDraft", () => {
  it("trims text, empties to null, dedupes tags and photos, drops blank recipe rows", () => {
    const clean = cleanSampleDraft(
      newSampleDraft({
        project_id: "p1",
        stage: " sampling ",
        fibre: "  Cotton   khadi ",
        yarn_count: "",
        dye: "   ",
        notes: "  Line one.\nLine two.  ",
        tags: ["Natural dye", " natural  dye", "", "Resist"],
        photo_item_ids: ["a", "b", "a"],
        recipe: [row({ step: " Bath ", minutes: 60, temp_c: 70 }), row({}), row({ step: "  " })],
      }),
    );
    expect(clean).toMatchObject({
      stage: "sampling",
      fibre: "Cotton khadi",
      yarn_count: null,
      dye: null,
      notes: "Line one.\nLine two.",
      tags: ["Natural dye", "Resist"],
      photo_item_ids: ["a", "b"],
    });
    expect(clean.recipe).toEqual([row({ step: "Bath", minutes: 60, temp_c: 70 })]);
  });

  it("drops a stage that has no project", () => {
    expect(cleanSampleDraft(newSampleDraft({ stage: "sampling" })).stage).toBeNull();
  });

  it("keeps the first spelling of each tag", () => {
    expect(cleanTags(["Indigo", "INDIGO", " indigo "])).toEqual(["Indigo"]);
    expect(cleanTags([])).toEqual([]);
  });
});

describe("sampleIssues", () => {
  const fields = (draft: Parameters<typeof sampleIssues>[0]) => sampleIssues(draft).map((issue) => issue.field);

  it("asks for a real technique", () => {
    const issues = sampleIssues(newSampleDraft({ technique: "knitted" as SampleTechnique }));
    expect(issues).toEqual([{ field: "technique", message: "Pick a technique." }]);
  });

  it("checks the GSM: 1 or more and no heavier than any fabric", () => {
    expect(fields(newSampleDraft({ gsm: 110 }))).toEqual([]);
    expect(sampleIssues(newSampleDraft({ gsm: 0 }))[0].message).toBe("Enter the GSM as a number, 1 or more, like 110.");
    // The message matches the rule: 0.5 is above 0 but below 1.
    expect(sampleIssues(newSampleDraft({ gsm: 0.5 }))).toEqual([{ field: "gsm", message: "Enter the GSM as a number, 1 or more, like 110." }]);
    expect(fields(newSampleDraft({ gsm: 1 }))).toEqual([]);
    expect(fields(newSampleDraft({ gsm: -5 }))).toEqual(["gsm"]);
    expect(fields(newSampleDraft({ gsm: Number.NaN }))).toEqual(["gsm"]);
    expect(sampleIssues(newSampleDraft({ gsm: 5000 }))[0].message).toBe("Check the GSM. 5000 is heavier than any fabric; most weigh 30 to 600.");
    expect(fields(newSampleDraft({ gsm: 2000 }))).toEqual([]);
  });

  it("needs a project before a stage", () => {
    expect(sampleIssues(newSampleDraft({ stage: "sampling" }))).toEqual([{ field: "stage", message: "Pick a project before you pick a stage." }]);
    expect(fields(newSampleDraft({ stage: "sampling", project_id: "p1" }))).toEqual([]);
  });

  it("checks each recipe step, naming the step", () => {
    const draft = newSampleDraft({
      recipe: [
        row({ step: "Mordant", ingredient: "Alum", amount: 10, unit: "% WOF", temp_c: 80, minutes: 45 }),
        row({ ingredient: "Madder root", amount: 30 }),
        row({ step: "Dye bath", amount: -1, unit: "g", temp_c: 300, minutes: -5 }),
        row({}),
        row({ step: "Vat", minutes: 30 * 24 * 60 + 1, unit: "cups" as RecipeRow["unit"] }),
      ],
    });
    expect(sampleIssues(draft)).toEqual([
      { field: "recipe.1.step", message: "Name step 2, like Mordant or Dye bath." },
      { field: "recipe.1.unit", message: "Add a unit for the amount in step 2, like % WOF or g." },
      { field: "recipe.2.amount", message: "Enter the amount in step 3 as a number, 0 or more." },
      { field: "recipe.2.temp_c", message: "Check the temperature in step 3. Enter it in °C, from 0 to 140." },
      { field: "recipe.2.minutes", message: "Check the time in step 3. Enter it in minutes, up to 30 days." },
      { field: "recipe.4.unit", message: "Pick a unit for step 5 from the list." },
      { field: "recipe.4.minutes", message: "Check the time in step 5. Enter it in minutes, up to 30 days." },
    ]);
  });

  it("writes messages without em dashes", () => {
    const draft = newSampleDraft({ gsm: 0, stage: "x", technique: "x" as SampleTechnique, recipe: [row({ amount: -1, temp_c: 999 })] });
    expect(sampleIssues(draft).every((issue) => !issue.message.includes("—"))).toBe(true);
  });
});

describe("sampleFromWeave", () => {
  it("drafts a woven sample from the Weave Draft Studio", () => {
    const draft = sampleFromWeave({ name: "Kora 2/2 twill", epi: 40, ppi: 36, project_id: "p3", stage: "develop" });
    expect(draft).toMatchObject({
      technique: "woven",
      project_id: "p3",
      stage: "develop",
      notes: 'From the weave draft "Kora 2/2 twill": 40 ends and 36 picks per inch.',
    });
    expect(sampleIssues(draft)).toEqual([]);
  });

  it("copes with a missing name, density or project", () => {
    expect(sampleFromWeave({ name: " ", epi: null, ppi: null, project_id: null, stage: "develop" })).toMatchObject({
      notes: 'From the weave draft "Untitled draft".',
      stage: null,
    });
    expect(sampleFromWeave({ name: "Plain", epi: 40, ppi: null, project_id: null }).notes).toBe(
      'From the weave draft "Plain": 40 ends per inch.',
    );
  });
});
