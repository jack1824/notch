import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { createCraftDoc, updateCraftDoc } from "../store/edits-toolkit";
import { buildSeed } from "../store/seed";
import { consentLine, craftListView, craftPhotoIds, craftStudyHref, craftStudyView, studioToday } from "./crafts";
import { studentOf } from "./studio";

// The craft studies' views on the seed: the list (Aditi's Dabu study, with its placeholders
// still to fill, CraftDoc.dc.html), one study with its context line and pictures, and what
// another student may not see.

const TODAY = "2026-10-03";
const ctx = { now: "2026-10-03T10:00:00.000Z", newId: () => "00000000-0000-4000-8000-00000000c001" };

describe("craftListView", () => {
  it("lists Aditi's Dabu study with what is still to fix", () => {
    const t = buildSeed();
    const view = craftListView(t, studentOf(t, "aditirao"), TODAY);
    expect(view.rows).toHaveLength(1);
    const [dabu] = view.rows;
    expect(dabu).toMatchObject({
      id: ID.toolkit.dabuStudy,
      href: `/studio/crafts/${ID.toolkit.dabuStudy}`,
      title: "Dabu mud-resist printing, Bagru",
      meta: ["Rajasthan", "Visited [date]", "5 steps", "3 motifs"],
      project: { title: "Monsoon, reworked in khadi" },
      ready: false,
      consentLine: "2 of 3 artisans have given consent",
      photo: null,
    });
    // Five step notes, three motif names and meanings, two credits: never filled in for her.
    expect(dabu.summary).toBe("13 things to fix");
  });

  it("offers the projects whose stages hold craft studies first", () => {
    const t = buildSeed();
    const view = craftListView(t, studentOf(t, "aditirao"), TODAY);
    expect(view.defaultProjectId).toBe(ID.project.monsoon);
    expect(view.projects[0]).toMatchObject({ id: ID.project.monsoon, stageLabel: "Research and craft study" });
  });

  it("is empty for Kabir, who can still start one on his project", () => {
    const t = buildSeed();
    const view = craftListView(t, studentOf(t, "kabirmenon"), TODAY);
    expect(view.rows).toEqual([]);
    expect(view.projects.length).toBeGreaterThan(0);
    expect(view.projects[0].stageLabel).toBeNull();
    expect(view.defaultProjectId).toBe(view.projects[0].id);
  });

  it("puts a new study first and shows its first photo", () => {
    const t = buildSeed();
    const aditi = studentOf(t, "aditirao");
    const doc = createCraftDoc(t, aditi, { project_id: ID.project.monsoon, craft: "Test kalamkari" }, ctx);
    updateCraftDoc(t, aditi, doc.id, { steps: [{ title: "", notes: "", photo_item_ids: [ID.item.ajrakh] }] }, ctx);
    const [first] = craftListView(t, aditi, TODAY).rows;
    expect(first).toMatchObject({
      title: "Test kalamkari",
      photo: { src: null, color: "#8E3328" },
      consentLine: "No artisans yet",
    });
    // The artisans are counted once, in the consent line.
    expect(first.meta).toEqual(["Visited [date]", "1 step", "0 motifs"]);
  });
});

describe("craftStudyView", () => {
  it("reads the study with its project, stage and pictures", () => {
    const t = buildSeed();
    const view = craftStudyView(t, studentOf(t, "aditirao"), ID.toolkit.dabuStudy, TODAY);
    expect(view?.context).toBe("Craft study  |  Linked to Monsoon, Research and craft study stage");
    expect(view?.uploadStage).toBe("research");
    expect(view?.project).toMatchObject({
      id: ID.project.monsoon,
      href: `/studio/workbench/${ID.project.monsoon}`,
      published: true,
      publicHref: "/aditirao/monsoon-reworked-in-khadi",
    });
    expect(view?.doc.steps.map((step) => step.title)).toEqual([
      "Preparing the cloth",
      "Printing the outline",
      "Applying the dabu resist",
      "Dyeing",
      "Washing and finishing",
    ]);
    expect(view?.pictures.every((picture) => picture.kind === "image")).toBe(true);
    expect(view?.today).toBe(TODAY);
  });

  it("gives the page a copy, so an edit there never reaches the tables", () => {
    const t = buildSeed();
    const view = craftStudyView(t, studentOf(t, "aditirao"), ID.toolkit.dabuStudy, TODAY);
    view?.doc.artisans.push({ name: "Test", role: "", consent: true, credit_as: "" });
    expect(t.craft_docs[0].artisans).toHaveLength(3);
  });

  it("is null for another student's study or an unknown id", () => {
    const t = buildSeed();
    expect(craftStudyView(t, studentOf(t, "kabirmenon"), ID.toolkit.dabuStudy, TODAY)).toBeNull();
    expect(craftStudyView(t, studentOf(t, "aditirao"), "nope", TODAY)).toBeNull();
    expect(craftStudyHref("a b")).toBe("/studio/crafts/a%20b");
  });
});

describe("helpers", () => {
  it("says who has given consent", () => {
    const artisan = (consent: boolean) => ({ name: "", role: "", consent, credit_as: "" });
    expect(consentLine({ artisans: [] })).toBe("No artisans yet");
    expect(consentLine({ artisans: [artisan(true)] })).toBe("1 artisan, consent given");
    expect(consentLine({ artisans: [artisan(false)] })).toBe("0 of 1 artisan has given consent");
    expect(consentLine({ artisans: [artisan(true), artisan(true)] })).toBe("All 2 artisans have given consent");
  });

  it("collects each picture once, steps first", () => {
    expect(
      craftPhotoIds({
        steps: [{ title: "", notes: "", photo_item_ids: ["b", "a"] }],
        motifs: [
          { item_id: "a", name: "", meaning_as_told: "" },
          { item_id: null, name: "", meaning_as_told: "" },
          { item_id: "c", name: "", meaning_as_told: "" },
        ],
      }),
    ).toEqual(["b", "a", "c"]);
  });

  it("reads today in the Studio's time zone", () => {
    expect(studioToday(new Date("2026-10-02T20:00:00.000Z"))).toBe("2026-10-03");
  });
});
