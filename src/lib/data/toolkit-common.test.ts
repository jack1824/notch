import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import {
  chooseToolProject,
  lookCountOf,
  ownToolRows,
  printPartnerOptions,
  publicCraftDocs,
  toolContextLine,
  toolItems,
  toolProjects,
} from "./toolkit-common";
import { studentOf } from "./studio";

// The toolkit's shared reads on the seed: the project picker and its stage line, the pictures
// a tool offers, the student's rows, and the public craft studies.

const t = buildSeed();
const aditi = studentOf(t, "aditirao");
const kabir = studentOf(t, "kabirmenon");
const KORA = "00000000-0000-4000-8000-000000000205";
const INDIGO = "00000000-0000-4000-8000-000000000207";

describe("toolProjects", () => {
  it("lists the active projects in the student's order, with the stage that offers the tool", () => {
    const options = toolProjects(t, aditi, "repeat_maker");
    expect(options.map((option) => option.title)).toEqual(["Monsoon, reworked in khadi", "Kolam, knitted", "Kora cotton, woven"]);
    expect(options[0]).toMatchObject({
      offersTool: true,
      stage: { key: "develop", label: "Repeats, colorways and weaves", number: 5 },
      href: `/studio/workbench/${ID.project.monsoon}`,
      lookCount: 6,
    });
    expect(toolContextLine(options[0])).toBe("Monsoon, reworked in khadi  |  Stage 5, Repeats, colorways and weaves");
  });

  it("names Kabir's fit stage as the mockup does, and offers no textile tool to a fashion project", () => {
    const [indigo] = toolProjects(t, kabir, "fit_log");
    expect(toolContextLine(indigo)).toBe("Indigo workwear, zero waste  |  Stage 7, Pattern, toile and fit");
    expect(toolProjects(t, kabir, "repeat_maker")[0]).toMatchObject({ offersTool: false, stage: null });
    expect(toolContextLine({ title: "Indigo workwear, zero waste", stage: null })).toBe("Indigo workwear, zero waste");
  });

  it("opens on the project asked for, else the first that offers the tool, else the lead", () => {
    const options = toolProjects(t, aditi, "weave_studio");
    expect(chooseToolProject(options, KORA)?.id).toBe(KORA);
    expect(chooseToolProject(options, "unknown")?.id).toBe(ID.project.monsoon);
    const noTool = options.map((option) => ({ ...option, offersTool: false }));
    expect(chooseToolProject(noTool)?.id).toBe(ID.project.monsoon);
    expect(chooseToolProject([])).toBeNull();
  });

  it("counts looks from the range plan first", () => {
    expect(lookCountOf(t, { id: INDIGO, look_count: 2 })).toBe(6);
    expect(lookCountOf(t, { id: ID.project.kolam, look_count: 4 })).toBe(4);
    expect(lookCountOf(t, { id: "none", look_count: null })).toBe(0);
  });
});

describe("toolItems", () => {
  it("offers the student's pictures, the stage's first, then the project's, then the newest", () => {
    const items = toolItems(t, aditi, { projectId: ID.project.monsoon, stage: "motif" });
    expect(items[0]).toMatchObject({ id: ID.item.ajrakh, inProject: true, stage: "motif", label: "Pinterest, Ajrakh board", src: null, color: "#8E3328" });
    expect(items.every((item) => item.kind === "image")).toBe(true);
    expect(items.some((item) => item.id === ID.item.workwearBoard)).toBe(false);
    const firstOutside = items.findIndex((item) => !item.inProject);
    expect(items.slice(firstOutside).every((item) => !item.inProject)).toBe(true);
  });

  it("can offer notes too, and every item without a project", () => {
    const all = toolItems(t, aditi, { kinds: ["image", "note"] });
    expect(all.some((item) => item.kind === "note")).toBe(true);
    expect(all.every((item) => !item.inProject && item.stage === null)).toBe(true);
  });
});

describe("ownToolRows", () => {
  it("reads the student's rows of a table, on a project when asked", () => {
    expect(ownToolRows(t, aditi, "samples").map((row) => row.id)).toEqual([ID.toolkit.koraSample, ID.toolkit.madderSample]);
    expect(ownToolRows(t, aditi, "samples", KORA).map((row) => row.id)).toEqual([ID.toolkit.koraSample]);
    expect(ownToolRows(t, kabir, "samples")).toEqual([]);
    expect(ownToolRows(t, kabir, "fittings", INDIGO)).toHaveLength(2);
  });

  it("sorts by time, not by the stored string, across time zone offsets", () => {
    const mixed = buildSeed();
    const [first, second] = ownToolRows(mixed, aditi, "samples");
    // 15:30 in Kolkata, written by the server, is later than 12:15 in Kolkata from the seed.
    first.created_at = "2026-09-25T12:15:00+05:30";
    second.created_at = "2026-09-25T10:00:00.000Z";
    expect(ownToolRows(mixed, aditi, "samples").map((row) => row.id)).toEqual([second.id, first.id]);
    // A row without a readable time sorts last.
    second.created_at = "not a time";
    expect(ownToolRows(mixed, aditi, "samples").map((row) => row.id)).toEqual([first.id, second.id]);
  });
});

describe("printPartnerOptions", () => {
  it("offers the placeholders until real partners exist", () => {
    expect(printPartnerOptions(t, "textile").map((partner) => partner.name)).toEqual(["[Digital textile printer]", "[Second textile printer]"]);
  });
});

describe("publicCraftDocs", () => {
  const monsoon = t.projects.find((project) => project.id === ID.project.monsoon)!;

  it("shows nothing while a study holds placeholders, even on a published project", () => {
    expect(monsoon.published_at).not.toBeNull();
    expect(publicCraftDocs(t, monsoon)).toEqual([]);
  });

  it("shows a finished study with consented artisans only, by their credit", () => {
    const tables = buildSeed();
    const doc = tables.craft_docs[0];
    Object.assign(doc, {
      visited_on: "2026-06-20",
      artisans: [
        { name: "Artisan A", role: "Master printer", consent: true, credit_as: "Artisan A, master printer, Bagru" },
        { name: "Artisan C", role: "Block carver", consent: false, credit_as: "" },
      ],
      steps: doc.steps.map((step, i) => ({ ...step, notes: `What the artisans showed in step ${i + 1}.` })),
      motifs: [{ item_id: null, name: "Motif one", meaning_as_told: "The artisans did not share a meaning for this motif." }],
    });
    const [shown] = publicCraftDocs(tables, monsoon);
    expect(shown.artisans).toEqual([{ credit: "Artisan A, master printer, Bagru", role: "Master printer" }]);
    expect(JSON.stringify(shown)).not.toContain("Artisan C");
    expect(publicCraftDocs(tables, { ...monsoon, published_at: null })).toEqual([]);
  });
});
