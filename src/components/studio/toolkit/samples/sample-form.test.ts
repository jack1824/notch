import { describe, expect, it } from "vitest";
import { sampleIssues } from "@/lib/samples";
import { MADDER_TEST } from "@/lib/samples/fixtures";
import { SAMPLE_LIMITS } from "@/lib/store/edits-toolkit";
import { addTags, draftOf, FIELD_LIMITS, formOf, issuesByField, newForm, newRowForm, parseMeasure } from "./sample-form";

// The sample form's fields and back: a saved sample round-trips, numbers are read as typed
// and caught by the engine's checks when they are not numbers, and tags are added as the
// engine cleans them.

describe("formOf and draftOf", () => {
  it("round-trip the mockup's madder test", () => {
    const form = formOf(MADDER_TEST);
    expect(form.gsm).toBe("110");
    expect(form.recipe[0]).toMatchObject({ step: "Bath", amount: "", unit: "", temp_c: "70", minutes: "60" });
    const draft: Partial<typeof MADDER_TEST> = { ...MADDER_TEST };
    delete draft.id;
    delete draft.owner_id;
    delete draft.created_at;
    expect(draftOf(form)).toEqual(draft);
  });

  it("start a new sample in the project and stage given, with no stage without a project", () => {
    expect(newForm({ project_id: "p", stage: "sampling" })).toMatchObject({
      project_id: "p",
      stage: "sampling",
      technique: "woven",
      gsm: "",
    });
    expect(newForm({ project_id: null, stage: "sampling" }).stage).toBeNull();
    const form = { ...newForm({ project_id: "p", stage: "sampling" }), project_id: null };
    expect(draftOf(form).stage).toBeNull();
  });

  it("keep the student's title, and send an empty one as none", () => {
    const form = { ...newForm({ project_id: null, stage: null }), title: "  Madder, third bath  " };
    expect(draftOf(form).title).toBe("Madder, third bath");
    expect(draftOf({ ...form, title: "   " }).title).toBeNull();
    expect(formOf({ ...MADDER_TEST, title: "Test 4" }).title).toBe("Test 4");
  });

  it("give every new step its own key", () => {
    expect(newRowForm().key).not.toBe(newRowForm().key);
  });
});

describe("parseMeasure", () => {
  it("reads numbers as typed, a comma as the decimal point, and leaves the rest for the checks", () => {
    expect(parseMeasure("")).toBeNull();
    expect(parseMeasure(" 110 ")).toBe(110);
    expect(parseMeasure("1,5")).toBe(1.5);
    expect(parseMeasure(".5")).toBe(0.5);
    expect(parseMeasure("110 gsm")).toBeNaN();
  });

  it("lets the engine name a GSM that is not a number", () => {
    const draft = draftOf({ ...newForm({ project_id: null, stage: null }), gsm: "light" });
    expect(issuesByField(sampleIssues(draft))).toEqual({ gsm: "Enter the GSM as a number, 1 or more, like 110." });
  });

  it("names the recipe step at fault", () => {
    const form = newForm({ project_id: null, stage: null });
    form.recipe = [{ ...newRowForm(), step: "Dye bath", amount: "30" }];
    expect(issuesByField(sampleIssues(draftOf(form)))).toEqual({
      "recipe.0.unit": "Add a unit for the amount in step 1, like % WOF or g.",
    });
  });
});

describe("addTags", () => {
  it("adds comma-separated tags once each, case ignored", () => {
    expect(addTags(["Natural dye"], "natural dye, Resist,  ,Handloom")).toEqual(["Natural dye", "Resist", "Handloom"]);
  });

  it("keeps to the limits", () => {
    const many = Array.from({ length: 25 }, (_, i) => `Tag ${i}`).join(",");
    expect(addTags([], many)).toHaveLength(FIELD_LIMITS.tags);
    expect(addTags([], "x".repeat(60))[0]).toHaveLength(FIELD_LIMITS.tag);
  });
});

describe("FIELD_LIMITS", () => {
  it("match the store's limits", () => {
    expect(FIELD_LIMITS.photos).toBe(SAMPLE_LIMITS.photos);
    expect(FIELD_LIMITS.tags).toBe(SAMPLE_LIMITS.tags);
    expect(FIELD_LIMITS.recipe).toBe(SAMPLE_LIMITS.recipe);
    expect(FIELD_LIMITS.fibre).toBe(SAMPLE_LIMITS.short);
    expect(FIELD_LIMITS.notes).toBe(SAMPLE_LIMITS.long);
  });
});
