import { describe, expect, it } from "vitest";
import { assistantInventions, withoutInventions } from "./assistant";
import { canPublish, checksSummary, craftChecks, errorsBySection, stepNumber } from "./checks";
import { addStep, moveStep, newArtisan, newCraftDoc, newMotif, newStep } from "./edits";
import { DABU, DABU_WRITTEN } from "./fixtures";
import { hiddenNames } from "./names";
import { bracketedPlaceholders, findPlaceholders, hasOwnText, isUnfilled, MEANING_NOT_SHARED, PLACEHOLDER, shownOr } from "./placeholders";
import type { CraftDoc } from "./types";
import {
  artisanCount,
  consentStatus,
  CRAFT_SECTIONS,
  craftContext,
  craftMeta,
  craftTitle,
  META_SEPARATOR,
  publicCraftDoc,
  visitDate,
} from "./view";

describe("placeholders", () => {
  it("finds bracketed text still to write", () => {
    expect(findPlaceholders("[Notes: which blocks, colors, and order of printing]")).toEqual(["[Notes: which blocks, colors, and order of printing]"]);
    expect(findPlaceholders("Visited [date] with [Artisan name].")).toEqual(["[date]", "[Artisan name]"]);
    // Nested brackets: the inner pair, and each lone outer bracket.
    expect(findPlaceholders("[[nested]]")).toEqual(["[", "[nested]", "]"]);
    expect(bracketedPlaceholders("[[nested]]")).toEqual(["[nested]"]);
    expect(findPlaceholders(PLACEHOLDER.meaning)).toEqual(["[as told by the artisan]"]);
  });

  it("leaves citations and [sic] alone", () => {
    expect(findPlaceholders("Washed twice [1] and dried [2, 3], then [4-6].")).toEqual([]);
    expect(findPlaceholders("They said it was 'chhapai' [sic].")).toEqual([]);
    expect(findPlaceholders("They said it was 'chhapai' [ SIC ].")).toEqual([]);
    expect(findPlaceholders("")).toEqual([]);
    expect(findPlaceholders(null)).toEqual([]);
  });

  it("counts empty brackets and brackets with no digit as text still to write", () => {
    // A citation needs a number; what is left after deleting a placeholder's words still blocks.
    expect(findPlaceholders("[]")).toEqual(["[]"]);
    expect(findPlaceholders("Teak blocks [ ].")).toEqual(["[ ]"]);
    expect(findPlaceholders("[,]")).toEqual(["[,]"]);
    expect(findPlaceholders("[-]")).toEqual(["[-]"]);
    expect(isUnfilled("Teak blocks [ ].")).toBe(true);
  });

  it("finds a lone bracket left when a placeholder is typed over", () => {
    const typedOver = "[Notes: which blocks, colors, and order of printing. Three blocks: outline, fill, border.";
    expect(findPlaceholders(typedOver)).toEqual([typedOver]);
    expect(isUnfilled(typedOver)).toBe(true);
    // A lone "]" marks its line up to the bracket; the next line is the student's own.
    expect(findPlaceholders("Teak blocks]\nTwo colors.")).toEqual(["Teak blocks]"]);
    expect(findPlaceholders("Visited [date] with the dyer [and")).toEqual(["[date]", "[and"]);
    expect(isUnfilled("Two colors [1].")).toBe(false);
  });

  it("tells a half-written field from an untouched placeholder", () => {
    expect(hasOwnText("[Notes: which blocks] Teak blocks, two colors.")).toBe(true);
    expect(hasOwnText("[Notes: which blocks, colors. Three blocks: outline.")).toBe(true);
    expect(hasOwnText("[Notes: which blocks]")).toBe(false);
    expect(hasOwnText(" [date] [Artisan name] ")).toBe(false);
    expect(hasOwnText("")).toBe(false);
  });

  it("treats empty text and text holding a placeholder as unfilled", () => {
    expect(isUnfilled("")).toBe(true);
    expect(isUnfilled("   ")).toBe(true);
    expect(isUnfilled(null)).toBe(true);
    expect(isUnfilled(undefined)).toBe(true);
    expect(isUnfilled(PLACEHOLDER.meaning)).toBe(true);
    // A placeholder edited half way still blocks.
    expect(isUnfilled("[Notes: which blocks] Teak blocks, two colors.")).toBe(true);
    expect(isUnfilled("Teak blocks, two colors.")).toBe(false);
    expect(isUnfilled(MEANING_NOT_SHARED)).toBe(false);
  });

  it("shows the placeholder until the student writes", () => {
    expect(shownOr("", PLACEHOLDER.meaning)).toBe("[as told by the artisan]");
    expect(shownOr("  ", PLACEHOLDER.artisanName)).toBe("[Artisan name]");
    expect(shownOr("Master printer", PLACEHOLDER.artisanName)).toBe("Master printer");
  });
});

describe("craftChecks", () => {
  it("blocks the mockup's study until its placeholders are written", () => {
    const checks = craftChecks(DABU);
    expect(canPublish(checks)).toBe(false);
    expect(checks.map((check) => `${check.level} ${check.field}`)).toEqual([
      "error steps.0.notes",
      "error steps.1.notes",
      "error steps.2.notes",
      "error steps.3.notes",
      "error steps.4.notes",
      "error artisans.0.credit_as",
      "error artisans.1.credit_as",
      "error motifs.0.name",
      "error motifs.0.meaning_as_told",
      "error motifs.1.name",
      "error motifs.1.meaning_as_told",
      "error motifs.2.name",
      "error motifs.2.meaning_as_told",
      "warning visited_on",
      "info artisans",
    ]);
    expect(checksSummary(checks)).toBe("13 things to fix");
    expect(errorsBySection(checks)).toEqual({ details: 0, process: 5, artisans: 2, tools: 0, motifs: 6, interventions: 0 });
  });

  it("says what to do, in plain words", () => {
    const messages = Object.fromEntries(craftChecks(DABU).map((check) => [check.id, check.message]));
    expect(messages["step-0-notes"]).toBe("Write what the artisans showed or told you in step 01.");
    expect(messages["artisan-0-credit"]).toBe("Ask artisan 1 how they want to be credited, and write it in.");
    expect(messages["motif-2-meaning"]).toBe("Write the meaning of motif 3 as the artisans told it, or note that they did not share one.");
    expect(messages["visited-on"]).toBe("Add the date of your visit.");
    expect(messages["artisans-hidden"]).toBe("1 artisan without recorded consent will not appear on your portfolio.");
    const all = craftChecks(newCraftDoc({ id: "x", owner_id: "o", project_id: "p", created_at: "2026-10-02T10:00:00+05:30" }));
    expect([...all, ...craftChecks(DABU)].every((check) => !check.message.includes("—"))).toBe(true);
  });

  it("lets a written study through, with an honest 'not shared' meaning", () => {
    const checks = craftChecks(DABU_WRITTEN, { today: "2026-10-02" });
    expect(canPublish(checks)).toBe(true);
    expect(checksSummary(checks)).toBe("Ready for your portfolio");
    // The unconsented artisan's placeholders never block: they are never shown.
    expect(checks).toEqual([
      {
        id: "artisans-hidden",
        level: "info",
        section: "artisans",
        field: "artisans",
        message: "1 artisan without recorded consent will not appear on your portfolio.",
      },
    ]);
  });

  it("asks for the craft, region and cluster", () => {
    const blank = newCraftDoc({ id: "x", owner_id: "o", project_id: "p", created_at: "2026-10-02T10:00:00+05:30" });
    const fields = craftChecks(blank).map((check) => `${check.level} ${check.field}`);
    expect(fields).toEqual(["error craft", "error region", "error cluster", "error steps", "warning visited_on", "warning artisans"]);
    expect(craftChecks({ ...DABU_WRITTEN, region: "[region]" }).map((check) => check.field)).toContain("region");
  });

  it("names the artisan once their name is written, and checks only consented ones", () => {
    const doc: CraftDoc = {
      ...DABU_WRITTEN,
      artisans: [
        { name: "Artisan A", role: "[role]", consent: true, credit_as: "[how they want to be credited]" },
        { name: "", role: "", consent: true, credit_as: "Artisan B" },
      ],
    };
    const messages = craftChecks(doc).map((check) => check.message);
    expect(messages).toEqual([
      "Ask Artisan A how they want to be credited, and write it in.",
      "Write the role of Artisan A, or leave it empty.",
    ]);
  });

  it("warns when nobody can be named, and leaves out the note then", () => {
    const nobody = { ...DABU_WRITTEN, artisans: DABU_WRITTEN.artisans.map((artisan) => ({ ...artisan, consent: false })) };
    const checks = craftChecks(nobody);
    expect(canPublish(checks)).toBe(true);
    expect(checks.map((check) => check.message)).toEqual([
      "No artisan has consent recorded, so your portfolio will not name anyone. Record consent where they gave it.",
    ]);
    expect(craftChecks({ ...DABU_WRITTEN, artisans: [] }).map((check) => check.message)).toEqual([
      "Add the artisans you worked with and record their consent, so you can credit them.",
    ]);
  });

  it("checks the visit date against today", () => {
    expect(craftChecks({ ...DABU_WRITTEN, visited_on: "2026-12-01" }, { today: "2026-10-02" }).map((check) => check.message)).toContain(
      "The visit date is after today. Check it.",
    );
    expect(craftChecks({ ...DABU_WRITTEN, visited_on: "2026-10-02" }, { today: "2026-10-02" }).map((check) => check.field)).not.toContain("visited_on");
  });

  it("blocks placeholders in tools and interventions, never empty ones", () => {
    const fields = craftChecks({ ...DABU_WRITTEN, tools: "[Tools: blocks, paste]", interventions: "Ideas [to add]" }).map((check) => check.field);
    expect(fields).toEqual(["tools", "interventions", "artisans"]);
    expect(canPublish(craftChecks({ ...DABU_WRITTEN, tools: "", interventions: "" }))).toBe(true);
  });

  it("asks for a step title and at least one step", () => {
    const untitled = { ...DABU_WRITTEN, steps: [{ ...DABU_WRITTEN.steps[0], title: " " }] };
    expect(craftChecks(untitled)[0]).toMatchObject({ field: "steps.0.title", message: "Give step 01 a title." });
    expect(craftChecks({ ...DABU_WRITTEN, steps: [] })[0]).toMatchObject({ field: "steps", message: "Add at least one step of the process." });
  });

  it("numbers steps as the mockup does", () => {
    expect(stepNumber(0)).toBe("01");
    expect(stepNumber(9)).toBe("10");
    expect(stepNumber(99)).toBe("100");
  });
});

describe("view", () => {
  it("writes the mockup's header lines", () => {
    expect(craftTitle(DABU)).toBe("Dabu mud-resist printing, Bagru");
    expect(craftMeta(DABU).join(META_SEPARATOR)).toBe("Rajasthan  |  Visited [date]  |  3 artisans");
    expect(craftContext("Monsoon, reworked in khadi", "Research and craft study")).toBe(
      "Craft study  |  Linked to Monsoon, Research and craft study stage",
    );
  });

  it("copes with what is not written yet", () => {
    expect(craftTitle({ craft: "", cluster: "" })).toBe("Untitled craft study");
    expect(craftTitle({ craft: "Kantha", cluster: "[cluster]" })).toBe("Kantha");
    expect(craftMeta({ region: "", visited_on: "2026-03-14", artisans: [] })).toEqual(["Visited Mar 14, 2026", "No artisans yet"]);
    expect(craftContext(null)).toBe("Craft study  |  Not linked to a project");
    expect(craftContext("Kolam, knitted")).toBe("Craft study  |  Linked to Kolam");
    expect(visitDate("2026-12-31")).toBe("Dec 31, 2026");
    expect(artisanCount(1)).toBe("1 artisan");
  });

  it("labels consent as the mockup's badges", () => {
    expect(consentStatus(DABU.artisans[0])).toEqual({ label: "Consent given", tone: "success" });
    expect(consentStatus(DABU.artisans[2])).toEqual({ label: "No consent yet", tone: "warning" });
  });

  it("has the mockup's tabs", () => {
    expect(CRAFT_SECTIONS.map((section) => section.label)).toEqual(["Process", "Artisans", "Tools and materials", "Motifs", "Design interventions"]);
  });
});

describe("publicCraftDoc", () => {
  it("never shows an artisan without consent, and shows credits, not names", () => {
    const shown = publicCraftDoc(DABU_WRITTEN);
    expect(shown.artisans).toEqual([
      { credit: "Artisan A, master printer, Bagru", role: "Master printer" },
      { credit: "Artisan B", role: "Dyer" },
    ]);
    const json = JSON.stringify(shown);
    expect(json).not.toContain("owner_id");
    expect(json).not.toContain('"name":"Artisan');
    expect(json).not.toContain("Block carver");
  });

  it("leaves out consented artisans with no credit, and never lets a placeholder through", () => {
    const shown = publicCraftDoc(DABU);
    expect(shown.artisans).toEqual([]);
    const strings: string[] = [];
    JSON.stringify(shown, (_key, value: unknown) => {
      if (typeof value === "string") strings.push(value);
      return value;
    });
    expect(strings.flatMap((text) => findPlaceholders(text))).toEqual([]);
    // The record itself still holds them.
    expect(findPlaceholders(DABU.steps[0].notes)).toHaveLength(1);
    expect(shown.steps[0]).toEqual({ title: "Preparing the cloth", notes: "", photo_item_ids: [] });
    expect(shown.motifs[0].meaning_as_told).toBe("");
  });

  it("copies arrays, so editing the view never edits the record", () => {
    const doc: CraftDoc = { ...DABU_WRITTEN, steps: [{ title: "Dyeing", notes: "Six dips.", photo_item_ids: ["a"] }] };
    publicCraftDoc(doc).steps[0].photo_item_ids.push("b");
    expect(doc.steps[0].photo_item_ids).toEqual(["a"]);
  });
});

describe("edits", () => {
  const blank = newCraftDoc({ id: "x", owner_id: "o", project_id: "p", created_at: "2026-10-02T10:00:00+05:30" });

  it("starts everything empty, and artisans without consent", () => {
    expect(blank).toMatchObject({ craft: "", region: "", cluster: "", visited_on: null, artisans: [], steps: [], motifs: [] });
    expect(newArtisan()).toEqual({ name: "", role: "", consent: false, credit_as: "" });
    expect(newStep("Dyeing")).toEqual({ title: "Dyeing", notes: "", photo_item_ids: [] });
    expect(newMotif("item-1", "Buta")).toEqual({ item_id: "item-1", name: "Buta", meaning_as_told: "" });
  });

  it("adds and reorders steps", () => {
    const three = addStep(addStep(addStep(blank, "One"), "Two"), "Three");
    expect(three.steps.map((step) => step.title)).toEqual(["One", "Two", "Three"]);
    expect(moveStep(three, 0, 2).steps.map((step) => step.title)).toEqual(["Two", "Three", "One"]);
    expect(moveStep(three, 2, -4).steps.map((step) => step.title)).toEqual(["Three", "One", "Two"]);
    expect(moveStep(three, 1, 1)).toBe(three);
    expect(moveStep(three, 5, 0)).toBe(three);
    expect(blank.steps).toEqual([]);
  });
});

describe("the Assistant never invents", () => {
  const before: CraftDoc = {
    ...DABU,
    steps: [{ title: "", notes: "They soak the cloth overnight. Then they beat it on the stone, three times!", photo_item_ids: [] }],
  };

  it("lets the Assistant split and title the student's own notes", () => {
    const after: CraftDoc = {
      ...before,
      steps: [
        { title: "Soaking", notes: "They soak the cloth overnight.", photo_item_ids: [] },
        { title: "Beating", notes: "then they beat it on the stone three times", photo_item_ids: [] },
      ],
    };
    expect(assistantInventions(before, after)).toEqual([]);
    expect(withoutInventions(before, after)).toBe(after);
  });

  it("catches process details the artisans did not give", () => {
    const after: CraftDoc = {
      ...before,
      steps: [{ title: "Soaking", notes: "They soak the cloth overnight. This softens the fibres.", photo_item_ids: [] }],
    };
    expect(assistantInventions(before, after)).toEqual([{ field: "steps.0.notes", sentence: "this softens the fibres", reason: "new" }]);
    // Only the invented sentence comes out; the student's own stays as it was written.
    expect(withoutInventions(before, after).steps[0]).toEqual({ title: "Soaking", notes: "They soak the cloth overnight.", photo_item_ids: [] });
  });

  it("catches a motif meaning, even 'not shared', that the student did not write", () => {
    const after: CraftDoc = {
      ...before,
      motifs: [
        { item_id: null, name: "", meaning_as_told: "A symbol of fertility." },
        { item_id: null, name: "", meaning_as_told: MEANING_NOT_SHARED },
        { item_id: null, name: "", meaning_as_told: PLACEHOLDER.meaning },
      ],
    };
    expect(assistantInventions(before, after).map((invention) => invention.field)).toEqual(["motifs.0.meaning_as_told", "motifs.1.meaning_as_told"]);
    // Back to what the student had: the placeholder, until they write the artisans' words.
    const cleaned = withoutInventions(before, after);
    expect(cleaned.motifs.map((motif) => motif.meaning_as_told)).toEqual([PLACEHOLDER.meaning, PLACEHOLDER.meaning, PLACEHOLDER.meaning]);
  });

  it("catches a motif name the student did not write, and keeps the ones they did", () => {
    const named: CraftDoc = { ...before, motifs: [{ item_id: null, name: "Buta", meaning_as_told: "" }] };
    const after: CraftDoc = {
      ...named,
      motifs: [
        { item_id: null, name: "Buta", meaning_as_told: "" },
        { item_id: null, name: "Tree of life", meaning_as_told: "" },
      ],
    };
    expect(assistantInventions(named, after)).toEqual([{ field: "motifs.1.name", sentence: "tree of life", reason: "new" }]);
    expect(withoutInventions(named, after).motifs.map((motif) => motif.name)).toEqual(["Buta", ""]);
  });

  it("matches whole words only", () => {
    const after: CraftDoc = { ...before, steps: [{ title: "", notes: "They soak the cloth overnigh", photo_item_ids: [] }] };
    expect(assistantInventions(before, after)).toHaveLength(1);
  });
});

describe("the Assistant guard covers every field", () => {
  it("locks artisans, consent, the visit date and the header, and checks titles, new steps and tools", () => {
    // The skeptical checker's probe: consent switched on, a credit written, an invented dye
    // process in tools, a retitled step, a new step and a new visit date.
    const after: CraftDoc = {
      ...DABU_WRITTEN,
      visited_on: "2026-01-15",
      artisans: DABU_WRITTEN.artisans.map((artisan, i) =>
        i === 2 ? { name: "Ramesh Chhipa", role: "Block carver", consent: true, credit_as: "Ramesh Chhipa, block carver" } : artisan,
      ),
      tools: `${DABU_WRITTEN.tools} Indigo vat fermented with jaggery for 15 days.`,
      steps: [
        ...DABU_WRITTEN.steps.map((step, i) => (i === 3 ? { ...step, title: "Dyeing in indigo, 7 dips, 3 days of drying" } : step)),
        { title: "Overprinting with alizarin and iron", notes: "", photo_item_ids: [] },
      ],
    };
    expect(assistantInventions(DABU_WRITTEN, after)).toEqual([
      { field: "visited_on", sentence: "2026-01-15", reason: "locked" },
      { field: "artisans.2.name", sentence: "Ramesh Chhipa", reason: "locked" },
      { field: "artisans.2.role", sentence: "Block carver", reason: "locked" },
      { field: "artisans.2.credit_as", sentence: "Ramesh Chhipa, block carver", reason: "locked" },
      { field: "artisans.2.consent", sentence: "true", reason: "locked" },
      { field: "steps.3.title", sentence: "dyeing in indigo 7 dips 3 days of drying", reason: "new" },
      { field: "steps.5.title", sentence: "overprinting with alizarin and iron", reason: "new" },
      { field: "tools", sentence: "indigo vat fermented with jaggery for 15 days", reason: "new" },
    ]);
    const cleaned = withoutInventions(DABU_WRITTEN, after);
    expect(cleaned.artisans).toEqual(DABU_WRITTEN.artisans);
    expect(cleaned.artisans[2].consent).toBe(false);
    expect(cleaned.visited_on).toBe(DABU_WRITTEN.visited_on);
    expect(cleaned.tools).toBe(DABU_WRITTEN.tools);
    expect(cleaned.steps.map((step) => step.title)).toEqual([...DABU_WRITTEN.steps.map((step, i) => (i === 3 ? "" : step.title)), ""]);
    expect(assistantInventions(DABU_WRITTEN, cleaned)).toEqual([]);
  });

  it("lets the Assistant tidy case and punctuation in locked text, but not add or remove artisans", () => {
    const tidied: CraftDoc = { ...DABU_WRITTEN, craft: "dabu mud resist printing", cluster: "BAGRU" };
    expect(assistantInventions(DABU_WRITTEN, tidied)).toEqual([]);
    const added: CraftDoc = { ...DABU_WRITTEN, artisans: [...DABU_WRITTEN.artisans, { name: "Gopal", role: "Dyer", consent: true, credit_as: "Gopal" }] };
    expect(assistantInventions(DABU_WRITTEN, added)).toEqual([{ field: "artisans.3", sentence: "Gopal", reason: "locked" }]);
    expect(withoutInventions(DABU_WRITTEN, added).artisans).toHaveLength(3);
    const removed: CraftDoc = { ...DABU_WRITTEN, artisans: DABU_WRITTEN.artisans.slice(0, 1) };
    expect(assistantInventions(DABU_WRITTEN, removed).map((invention) => invention.field)).toEqual(["artisans.1", "artisans.2"]);
    expect(withoutInventions(DABU_WRITTEN, removed).artisans).toEqual(DABU_WRITTEN.artisans);
    const renamed: CraftDoc = { ...DABU_WRITTEN, region: "Gujarat" };
    expect(assistantInventions(DABU_WRITTEN, renamed)).toEqual([{ field: "region", sentence: "Gujarat", reason: "locked" }]);
    expect(withoutInventions(DABU_WRITTEN, renamed).region).toBe("Rajasthan");
  });

  it("titles steps with the student's words in any form, and their numbers only", () => {
    const before: CraftDoc = {
      ...DABU_WRITTEN,
      steps: [{ title: "", notes: "They dipped it in the vat 6 times. It dried in the sun between dips.", photo_item_ids: [] }],
    };
    const titled = (title: string): CraftDoc => ({ ...before, steps: [{ ...before.steps[0], title }] });
    expect(assistantInventions(before, titled("Dipping and drying"))).toEqual([]);
    expect(assistantInventions(before, titled("6 dips in the vat"))).toEqual([]);
    expect(assistantInventions(before, titled("Dabu printing"))).toEqual([]);
    expect(assistantInventions(before, titled("7 dips in the vat"))).toEqual([{ field: "steps.0.title", sentence: "7 dips in the vat", reason: "new" }]);
    expect(assistantInventions(before, titled("Indigo dipping"))).toHaveLength(1);
  });

  it("checks photos the Assistant puts on steps and motifs", () => {
    const before: CraftDoc = {
      ...DABU_WRITTEN,
      steps: [{ title: "Dyeing", notes: "Six dips.", photo_item_ids: ["photo-1"] }],
      motifs: [{ item_id: "motif-1", name: "Buta", meaning_as_told: MEANING_NOT_SHARED }],
    };
    const moved: CraftDoc = {
      ...before,
      steps: [
        { title: "Dyeing", notes: "Six dips.", photo_item_ids: [] },
        { title: "", notes: "", photo_item_ids: ["photo-1"] },
      ],
    };
    expect(assistantInventions(before, moved)).toEqual([]);
    const swapped: CraftDoc = {
      ...before,
      steps: [{ ...before.steps[0], photo_item_ids: ["photo-1", "other"] }],
      motifs: [{ ...before.motifs[0], item_id: "photo-1" }],
    };
    expect(assistantInventions(before, swapped)).toEqual([
      { field: "steps.0.photo_item_ids", sentence: "other", reason: "locked" },
      { field: "motifs.0.item_id", sentence: "photo-1", reason: "locked" },
    ]);
    const cleaned = withoutInventions(before, swapped);
    expect(cleaned.steps[0].photo_item_ids).toEqual(["photo-1"]);
    expect(cleaned.motifs[0].item_id).toBe("motif-1");
  });

  it("does not let an invented detail pass as a placeholder", () => {
    const after: CraftDoc = { ...DABU_WRITTEN, steps: DABU_WRITTEN.steps.map((step, i) => (i === 0 ? { ...step, notes: "[Soaked in cow dung for 3 days]" } : step)) };
    expect(assistantInventions(DABU_WRITTEN, after)).toEqual([{ field: "steps.0.notes", sentence: "soaked in cow dung for 3 days", reason: "new" }]);
    // The student's own placeholders, and the mockup's, may stay.
    const kept: CraftDoc = { ...DABU, steps: DABU.steps.map((step) => ({ ...step, notes: `${step.notes} ${PLACEHOLDER.stepNotes}` })) };
    expect(assistantInventions(DABU, kept)).toEqual([]);
  });

  it("keeps a student's placeholder whole, even with a full stop inside", () => {
    const before: CraftDoc = {
      ...DABU_WRITTEN,
      steps: [{ title: "Dyeing", notes: "Indigo vat. [Notes: dye. Number of dips] Dry in the sun.", photo_item_ids: [] }],
    };
    const split: CraftDoc = {
      ...before,
      steps: [
        { title: "Dyeing", notes: "Indigo vat. [Notes: dye. Number of dips]", photo_item_ids: [] },
        { title: "Drying", notes: "Dry in the sun.", photo_item_ids: [] },
      ],
    };
    expect(assistantInventions(before, split)).toEqual([]);
    const added: CraftDoc = { ...split, steps: [{ ...split.steps[0], notes: `${split.steps[0].notes} Six dips.` }, split.steps[1]] };
    expect(assistantInventions(before, added)).toEqual([{ field: "steps.0.notes", sentence: "six dips", reason: "new" }]);
    // Taking the invented sentence out leaves the placeholder as it was.
    expect(withoutInventions(before, added).steps[0].notes).toBe("Indigo vat. [Notes: dye. Number of dips]");
  });
});

describe("the Assistant guard keeps every sentence in its place", () => {
  const before: CraftDoc = {
    ...DABU_WRITTEN,
    motifs: [
      { item_id: null, name: "Peacock", meaning_as_told: "We asked if the peacock means love and they said no, it is only decoration." },
      { item_id: null, name: "Lotus", meaning_as_told: "Purity, the master printer said." },
    ],
    interventions: "A symbol of monsoon rain fits my brief.",
  };
  const withMotifs = (motifs: CraftDoc["motifs"]): CraftDoc => ({ ...before, motifs });

  it("rejects a fragment that turns the artisans' no into a yes", () => {
    const after = withMotifs([{ ...before.motifs[0], meaning_as_told: "The peacock means love." }, before.motifs[1]]);
    expect(assistantInventions(before, after)).toEqual([{ field: "motifs.0.meaning_as_told", sentence: "the peacock means love", reason: "new" }]);
    expect(withoutInventions(before, after).motifs[0].meaning_as_told).toBe(before.motifs[0].meaning_as_told);
  });

  it("rejects the student's own idea passed off as the artisans' meaning", () => {
    const after = withMotifs([before.motifs[0], { ...before.motifs[1], meaning_as_told: "A symbol of monsoon rain fits my brief." }]);
    expect(assistantInventions(before, after)).toEqual([
      { field: "motifs.1.meaning_as_told", sentence: "a symbol of monsoon rain fits my brief", reason: "moved" },
    ]);
    expect(canPublish(craftChecks(withoutInventions(before, after)))).toBe(true);
    expect(withoutInventions(before, after).motifs[1].meaning_as_told).toBe("Purity, the master printer said.");
  });

  it("rejects meanings swapped between motifs, and names swapped too", () => {
    const swapped = withMotifs([
      { ...before.motifs[0], meaning_as_told: before.motifs[1].meaning_as_told },
      { ...before.motifs[1], meaning_as_told: before.motifs[0].meaning_as_told },
    ]);
    expect(assistantInventions(before, swapped).map((invention) => `${invention.field} ${invention.reason}`)).toEqual([
      "motifs.0.meaning_as_told moved",
      "motifs.1.meaning_as_told moved",
    ]);
    expect(withoutInventions(before, swapped).motifs).toEqual(before.motifs);
    const renamed = withMotifs([{ ...before.motifs[0], name: "Lotus" }, { ...before.motifs[1], name: "Peacock" }]);
    expect(assistantInventions(before, renamed).map((invention) => invention.field)).toEqual(["motifs.0.name", "motifs.1.name"]);
  });

  it("rejects artisans' words moved into the student's interventions", () => {
    const after: CraftDoc = { ...before, interventions: `${before.interventions} Purity, the master printer said.` };
    expect(assistantInventions(before, after)).toEqual([{ field: "interventions", sentence: "purity the master printer said", reason: "moved" }]);
    expect(withoutInventions(before, after).interventions).toBe(before.interventions);
  });

  it("brings back motifs the Assistant removed", () => {
    const after = withMotifs(before.motifs.slice(1));
    const fields = assistantInventions(before, after).map((invention) => invention.field);
    expect(fields).toEqual(["motifs.0.name", "motifs.0.meaning_as_told", "motifs.1"]);
    expect(withoutInventions(before, after).motifs).toEqual(before.motifs);
  });

  it("rejects notes rotated between the student's own titled steps", () => {
    const steps = ["Soak overnight.", "Print the outline.", "Apply the mud.", "Dip six times.", "Wash in the river."];
    const own: CraftDoc = { ...before, steps: DABU_WRITTEN.steps.map((step, i) => ({ ...step, notes: steps[i] })) };
    const rotated: CraftDoc = { ...own, steps: own.steps.map((step, i) => ({ ...step, notes: steps[(i + 1) % steps.length] })) };
    const found = assistantInventions(own, rotated);
    expect(found).toHaveLength(5);
    expect(found.every((invention) => invention.reason === "moved")).toBe(true);
    expect(withoutInventions(own, rotated).steps.every((step) => step.notes === "")).toBe(true);
  });

  it("still lets the Assistant split a step into new ones, or sort an untitled dump", () => {
    const own: CraftDoc = {
      ...before,
      steps: [{ title: "Dyeing", notes: "Dip six times in indigo. Dry in the sun between dips.", photo_item_ids: [] }],
    };
    const split: CraftDoc = {
      ...own,
      steps: [
        { title: "Dyeing", notes: "Dip six times in indigo.", photo_item_ids: [] },
        { title: "Drying", notes: "Dry in the sun between dips.", photo_item_ids: [] },
      ],
    };
    expect(assistantInventions(own, split)).toEqual([]);
    const dump: CraftDoc = { ...own, steps: [{ title: "", notes: "Soak overnight. Print the outline.", photo_item_ids: [] }, ...DABU_WRITTEN.steps.slice(1, 2)] };
    const sorted: CraftDoc = {
      ...dump,
      steps: [
        { title: "Soaking", notes: "Soak overnight.", photo_item_ids: [] },
        { ...DABU_WRITTEN.steps[1], notes: `${DABU_WRITTEN.steps[1].notes} Print the outline.` },
      ],
    };
    expect(assistantInventions(dump, sorted)).toEqual([]);
  });
});

describe("artisans without consent are never named publicly", () => {
  const withRamesh = (notes: string, extra: Partial<CraftDoc> = {}): CraftDoc => ({
    ...DABU_WRITTEN,
    artisans: [...DABU_WRITTEN.artisans.slice(0, 2), { name: "Ramesh Chhipa", role: "Block carver", consent: false, credit_as: "" }],
    steps: DABU_WRITTEN.steps.map((step, i) => (i === 1 ? { ...step, notes } : step)),
    ...extra,
  });

  it("blocks publishing where the notes name them, by full or first name", () => {
    const doc = withRamesh("Ramesh carved the outline blocks in teak and showed us how.");
    const checks = craftChecks(doc);
    expect(checks.filter((check) => check.level === "error")).toEqual([
      {
        id: "hidden-2-steps.1.notes",
        level: "error",
        section: "process",
        field: "steps.1.notes",
        message: "Remove Ramesh from step 02, or record their consent.",
      },
    ]);
    expect(canPublish(checks)).toBe(false);
    expect(craftChecks(withRamesh("We met ramesh chhipa at his workshop.")).find((check) => check.level === "error")?.message).toBe(
      "Remove Ramesh Chhipa from step 02, or record their consent.",
    );
    // Recording consent clears it.
    const consented = { ...doc, artisans: doc.artisans.map((artisan, i) => (i === 2 ? { ...artisan, consent: true, credit_as: "Ramesh Chhipa" } : artisan)) };
    expect(canPublish(craftChecks(consented))).toBe(true);
    // The checker's probe: a one-word name.
    const oneWord = { ...doc, artisans: doc.artisans.map((artisan, i) => (i === 2 ? { ...artisan, name: "Ramesh" } : artisan)) };
    expect(craftChecks(oneWord).find((check) => check.level === "error")?.message).toBe("Remove Ramesh from step 02, or record their consent.");
    expect(publicCraftDoc(oneWord).steps[1].notes).toBe("");
  });

  it("looks in every public text, and in the other artisans' credits", () => {
    const doc = withRamesh("Three blocks.", {
      tools: "Blocks carved by Ramesh.",
      motifs: [{ item_id: null, name: "Ramesh's buta", meaning_as_told: MEANING_NOT_SHARED }],
      interventions: "Work with Ramesh on a lighter block.",
    });
    doc.artisans[1] = { ...doc.artisans[1], credit_as: "Artisan B, with Ramesh Chhipa" };
    const fields = craftChecks(doc)
      .filter((check) => check.id.startsWith("hidden"))
      .map((check) => `${check.section} ${check.field}`);
    expect(fields).toEqual(["artisans artisans.1.credit_as", "tools tools", "motifs motifs.0.name", "interventions interventions"]);
  });

  it("matches whole words only, and leaves out a first name a consented artisan shares", () => {
    expect(canPublish(craftChecks(withRamesh("Rameshwar showed us the vat.")))).toBe(true);
    const shared: CraftDoc = withRamesh("Ramesh printed the border.");
    shared.artisans[0] = { name: "Ramesh Kumar", role: "Master printer", consent: true, credit_as: "Ramesh Kumar" };
    expect(canPublish(craftChecks(shared))).toBe(true);
    expect(hiddenNames(shared.artisans).map((name) => name.name)).toEqual(["Ramesh Chhipa"]);
    // Honorifics are not names on their own.
    expect(hiddenNames([{ name: "Shri Gopal Chhipa", role: "", consent: false, credit_as: "" }]).map((name) => name.name)).toEqual([
      "Shri Gopal Chhipa",
      "Gopal Chhipa",
      "Gopal",
    ]);
    // A placeholder name names nobody.
    expect(hiddenNames(DABU.artisans)).toEqual([]);
  });

  it("keeps their names off the public view even if the checks were skipped", () => {
    const doc = withRamesh("Ramesh carved the outline blocks in teak and showed us how.");
    doc.artisans[1] = { ...doc.artisans[1], credit_as: "Artisan B, with Ramesh Chhipa" };
    const shown = publicCraftDoc(doc);
    expect(shown.steps[1].notes).toBe("");
    expect(shown.steps[0].notes).toBe(DABU_WRITTEN.steps[0].notes);
    expect(shown.artisans).toEqual([{ credit: "Artisan A, master printer, Bagru", role: "Master printer" }]);
    expect(JSON.stringify(shown)).not.toMatch(/ramesh/i);
  });
});

describe("a placeholder typed over still blocks", () => {
  const typedOver = "[Notes: which blocks, colors, and order of printing. Three blocks: outline, fill, border.";
  const doc: CraftDoc = { ...DABU_WRITTEN, steps: DABU_WRITTEN.steps.map((step, i) => (i === 1 ? { ...step, notes: typedOver } : step)) };

  it("blocks publishing and asks to finish the brackets, not to write again", () => {
    const checks = craftChecks(doc);
    expect(canPublish(checks)).toBe(false);
    expect(checks[0]).toMatchObject({ field: "steps.1.notes", message: "Finish or delete the text in square brackets in step 02." });
    expect(publicCraftDoc(doc).steps[1].notes).toBe("");
  });

  it("says the same for a half-written meaning, credit or title", () => {
    const half: CraftDoc = {
      ...DABU_WRITTEN,
      artisans: [{ ...DABU_WRITTEN.artisans[0], credit_as: "Artisan A, [village]" }],
      steps: [{ ...DABU_WRITTEN.steps[0], title: "Preparing [the cloth" }],
      motifs: [{ item_id: null, name: "Buta", meaning_as_told: "[as told by the artisan] Good luck." }],
    };
    expect(craftChecks(half).filter((check) => check.level === "error").map((check) => check.message)).toEqual([
      "Finish or delete the text in square brackets in the title of step 01.",
      "Finish or delete the text in square brackets in the credit for Artisan A.",
      "Finish or delete the text in square brackets in the meaning of Buta.",
    ]);
  });
});
