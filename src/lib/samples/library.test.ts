import { describe, expect, it } from "vitest";
import { KOLAM_ID, MADDER_TEST, MONSOON_ID, PHOTOS, SAMPLES } from "./fixtures";
import {
  fibreOptions,
  fibresOf,
  filterSamples,
  isFiltered,
  isPublicSample,
  META_SEPARATOR,
  NO_FILTER,
  projectOptions,
  sampleColorClusters,
  sampleContext,
  sampleCountLabel,
  sampleMeta,
  sampleSpecRows,
  sampleTitle,
  samplesByYear,
  sortSamples,
  techniqueLabel,
  techniqueOptions,
} from "./library";
import type { Sample } from "./types";

const ids = (samples: readonly Sample[]) => samples.map((sample) => sample.id);

describe("techniqueOptions", () => {
  it("lists the techniques in use, most used first, with the plan's labels", () => {
    expect(techniqueOptions(SAMPLES)).toEqual([
      { value: "dyed", label: "Dyed", count: 3 },
      { value: "woven", label: "Woven", count: 2 },
      { value: "block_print", label: "Block print", count: 2 },
      { value: "embroidered", label: "Embroidery", count: 1 },
    ]);
    expect(techniqueOptions([])).toEqual([]);
    expect(techniqueLabel("screen_print")).toBe("Screen print");
    expect(techniqueLabel("digital_print")).toBe("Digital print");
  });
});

describe("fibres", () => {
  it("reads whole fibre words from the free text", () => {
    expect(fibresOf({ fibre: "Cotton khadi" })).toEqual(["Cotton", "Khadi"]);
    expect(fibresOf({ fibre: "Mulberry silk" })).toEqual(["Silk"]);
    expect(fibresOf({ fibre: "Silkworm cocoon fluff" })).toEqual(["Silkworm cocoon fluff"]);
    expect(fibresOf({ fibre: "  pineapple   fibre " })).toEqual(["Pineapple fibre"]);
    expect(fibresOf({ fibre: "" })).toEqual([]);
    expect(fibresOf({ fibre: null })).toEqual([]);
  });

  it("makes the mockup's fibre chips: Cotton, Silk, Khadi", () => {
    expect(fibreOptions(SAMPLES)).toEqual([
      { value: "Cotton", label: "Cotton", count: 5 },
      { value: "Silk", label: "Silk", count: 3 },
      { value: "Khadi", label: "Khadi", count: 1 },
    ]);
  });
});

describe("filterSamples", () => {
  it("shows everything with no filter", () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(filterSamples(SAMPLES, NO_FILTER, PHOTOS)).toEqual(SAMPLES);
  });

  it("matches any chip within a group, and every group together", () => {
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, techniques: ["block_print"] }))).toEqual(["s1", "s5"]);
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, techniques: ["block_print", "woven"] }))).toEqual(["s1", "s4", "s5", "s7"]);
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, fibres: ["Khadi"] }))).toEqual(["s1"]);
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, fibres: ["Silk"] }))).toEqual(["s2", "s5", "s6"]);
    const dyedSilk = { ...NO_FILTER, techniques: ["dyed" as const], fibres: ["Silk"] };
    expect(isFiltered(dyedSilk)).toBe(true);
    expect(ids(filterSamples(SAMPLES, dyedSilk))).toEqual(["s2", "s6"]);
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, tags: ["Handloom", "Resist"] }))).toEqual(["s3", "s4"]);
  });

  it("filters by project, with null for samples outside any project", () => {
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, projects: [KOLAM_ID] }))).toEqual(["s6"]);
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, projects: [null] }))).toEqual(["s4", "s7", "s8"]);
  });

  it("filters by color through the photos' palettes", () => {
    const clusters = sampleColorClusters(SAMPLES, PHOTOS);
    const indigo = clusters.find((cluster) => cluster.name === "Indigo")!;
    expect(ids(filterSamples(SAMPLES, { ...NO_FILTER, colors: [indigo] }, PHOTOS))).toEqual(["s3", "s7"]);
    // Without the photo items, nothing can match a color.
    expect(filterSamples(SAMPLES, { ...NO_FILTER, colors: [indigo] })).toEqual([]);
    const noPhoto = { ...MADDER_TEST, id: "s9", photo_item_ids: [] };
    expect(filterSamples([noPhoto], { ...NO_FILTER, colors: [indigo] }, PHOTOS)).toEqual([]);
  });
});

describe("sampleColorClusters", () => {
  it("clusters the photos' palettes like the Swatchbook's filter row", () => {
    const names = sampleColorClusters(SAMPLES, PHOTOS).map((cluster) => cluster.name);
    expect(names).toEqual(expect.arrayContaining(["Madder red", "Indigo", "Turmeric", "Raw khadi"]));
    expect(sampleColorClusters(SAMPLES, PHOTOS, 2)).toHaveLength(2);
    expect(sampleColorClusters([], PHOTOS)).toEqual([]);
  });
});

describe("projectOptions", () => {
  it("lists projects with samples, most first, and No project last", () => {
    const projects = [
      { id: MONSOON_ID, title: "Monsoon, reworked in khadi" },
      { id: KOLAM_ID, title: "Kolam, knitted" },
    ];
    expect(projectOptions(SAMPLES, projects)).toEqual([
      { value: MONSOON_ID, label: "Monsoon, reworked in khadi", count: 4 },
      { value: KOLAM_ID, label: "Kolam, knitted", count: 1 },
      { value: null, label: "No project", count: 3 },
    ]);
    // A project the caller did not pass (archived, say) still gets a chip.
    expect(projectOptions(SAMPLES, [])[0].label).toBe("Other project");
  });
});

describe("order and the four-year library", () => {
  it("sorts newest first by the moment, not the text", () => {
    expect(ids(sortSamples(SAMPLES))).toEqual(["s1", "s2", "s6", "s3", "s5", "s4", "s7", "s8"]);
    expect(ids(sortSamples(SAMPLES, "oldest"))).toEqual(["s8", "s7", "s4", "s5", "s3", "s6", "s2", "s1"]);
    // 06:00 UTC is later than 11:00 in India the same day.
    const utc = { ...MADDER_TEST, id: "utc", created_at: "2026-09-12T06:00:00Z" };
    expect(ids(sortSamples([MADDER_TEST, utc]))).toEqual(["utc", "s1"]);
    // Same moment: by id, so the order is stable.
    expect(ids(sortSamples([{ ...MADDER_TEST, id: "b" }, { ...MADDER_TEST, id: "a" }]))).toEqual(["a", "b"]);
  });

  it("groups by year, newest year first", () => {
    const years = samplesByYear(SAMPLES);
    expect(years.map((year) => [year.year, ids(year.samples)])).toEqual([
      ["2026", ["s1", "s2", "s6", "s3", "s5"]],
      ["2025", ["s4"]],
      ["2024", ["s7"]],
      ["2023", ["s8"]],
    ]);
    expect(samplesByYear([])).toEqual([]);
  });

  it("reads the year in the Studio's time zone, not UTC", () => {
    // Logged at 00:30 on 1 January 2027 in India; the store writes it in UTC.
    const newYear = { ...MADDER_TEST, id: "ny", created_at: "2026-12-31T19:00:00.000Z" };
    expect(samplesByYear([newYear]).map((year) => year.year)).toEqual(["2027"]);
    expect(samplesByYear([newYear], "UTC").map((year) => year.year)).toEqual(["2026"]);
    // Written with an offset, the same moment.
    expect(samplesByYear([{ ...newYear, created_at: "2027-01-01T00:30:00+05:30" }]).map((year) => year.year)).toEqual(["2027"]);
    // An unreadable date still lands somewhere.
    expect(samplesByYear([{ ...newYear, created_at: "2025 sometime" }]).map((year) => year.year)).toEqual(["2025"]);
  });
});

describe("labels", () => {
  it("counts as the mockup does", () => {
    expect(sampleCountLabel(86, 86)).toBe("86 samples");
    expect(sampleCountLabel(12, 86)).toBe("12 of 86 samples");
    expect(sampleCountLabel(0, 86)).toBe("0 of 86 samples");
    expect(sampleCountLabel(1, 1)).toBe("1 sample");
    expect(sampleCountLabel(0, 0)).toBe("No samples yet");
  });

  it("titles a card by its photo, else by technique and fibre", () => {
    expect(sampleTitle(MADDER_TEST, PHOTOS)).toBe("Madder on khadi, test 4");
    expect(sampleTitle(MADDER_TEST)).toBe("Block print on cotton khadi");
    expect(sampleTitle({ ...MADDER_TEST, fibre: null, photo_item_ids: [] })).toBe("Block print");
    // An untitled first photo gives way to the next.
    const untitled = { ...PHOTOS[0], id: "blank", title: "  " };
    expect(sampleTitle({ ...MADDER_TEST, photo_item_ids: ["blank", "p1"] }, [untitled, ...PHOTOS])).toBe("Madder on khadi, test 4");
  });

  it("writes a plain title for every technique, keeping names as the student wrote them", () => {
    const untitled = (technique: Sample["technique"], fibre: string | null) => sampleTitle({ ...MADDER_TEST, photo_item_ids: [], technique, fibre });
    const eri = "Eri silk from Assam";
    expect(untitled("dyed", eri)).toBe("Dyed eri silk from Assam");
    expect(untitled("woven", eri)).toBe("Woven eri silk from Assam");
    expect(untitled("other", eri)).toBe("Sample of eri silk from Assam");
    expect(untitled("screen_print", eri)).toBe("Screen print on eri silk from Assam");
    expect(untitled("digital_print", "Cotton")).toBe("Digital print on cotton");
    expect(untitled("embroidered", "  Khadi  cotton ")).toBe("Embroidery on khadi cotton");
    // Names and acronyms keep their capitals.
    expect(untitled("dyed", "Assam silk")).toBe("Dyed Assam silk");
    expect(untitled("block_print", "BCI cotton")).toBe("Block print on BCI cotton");
    expect(untitled("woven", "COTTON")).toBe("Woven COTTON");
    // Without a fibre.
    expect(["woven", "block_print", "screen_print", "digital_print", "dyed", "embroidered", "other"].map((t) => untitled(t as Sample["technique"], null))).toEqual([
      "Woven sample",
      "Block print",
      "Screen print",
      "Digital print",
      "Dyed sample",
      "Embroidery",
      "Sample",
    ]);
  });

  it("writes the card's mono facts: technique, fibre, GSM, yarn count", () => {
    expect(sampleMeta(MADDER_TEST)).toEqual(["Block print", "Cotton khadi", "110 GSM", "60s"]);
    expect(sampleMeta(MADDER_TEST).join(META_SEPARATOR)).toBe("Block print  |  Cotton khadi  |  110 GSM  |  60s");
    expect(sampleMeta(SAMPLES[7])).toEqual(["Embroidery", "cotton"]);
  });

  it("reproduces the mockup's detail rows, with °C", () => {
    expect(sampleSpecRows(MADDER_TEST)).toEqual([
      { key: "fibre", label: "Fibre", value: "Cotton khadi" },
      { key: "yarn_count", label: "Yarn count", value: "60s" },
      { key: "gsm", label: "GSM", value: "110" },
      { key: "mordant", label: "Mordant", value: "Alum, 10% WOF" },
      { key: "dye", label: "Dye", value: "Madder root, 30% WOF" },
      { key: "recipe.0", label: "Bath", value: "60 min at 70 °C" },
    ]);
    expect(sampleSpecRows(SAMPLES[1])).toEqual([{ key: "fibre", label: "Fibre", value: "Tussar silk" }]);
  });

  it("shows each label once when the recipe has Mordant and Dye steps", () => {
    const recipe = [
      { step: "Mordant", ingredient: "Alum", amount: 10, unit: "% WOF" as const, temp_c: 80, minutes: 60 },
      { step: "dye", ingredient: null, amount: null, unit: null, temp_c: 70, minutes: 60 },
      { step: "Dye", ingredient: "Madder root", amount: 15, unit: "% WOF" as const, temp_c: 70, minutes: 30 },
    ];
    const rows = sampleSpecRows({ ...MADDER_TEST, recipe });
    expect(rows.map((row) => `${row.label}: ${row.value}`)).toEqual([
      "Fibre: Cotton khadi",
      "Yarn count: 60s",
      "GSM: 110",
      // The step names what went in, so it wins.
      "Mordant: Alum, 10% WOF, 60 min at 80 °C",
      // The step only has the bath, so the free text leads it.
      "dye: Madder root, 30% WOF, 60 min at 70 °C",
      // A second dye bath is its own step.
      "Dye: Madder root, 15% WOF, 30 min at 70 °C",
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
    // A step with only its name still carries the free text.
    const bare = sampleSpecRows({ ...MADDER_TEST, recipe: [{ step: "Mordant", ingredient: null, amount: null, unit: null, temp_c: null, minutes: null }] });
    expect(bare.filter((row) => row.label === "Mordant")).toEqual([{ key: "recipe.0", label: "Mordant", value: "Alum, 10% WOF" }]);
  });

  it("writes the project and stage line", () => {
    expect(sampleContext({ title: "Monsoon, reworked in khadi" }, "Sampling")).toBe("Monsoon, reworked in khadi  |  Sampling stage");
    expect(sampleContext({ title: "Monsoon, reworked in khadi" }, null)).toBe("Monsoon, reworked in khadi");
    expect(sampleContext(null)).toBe("Not linked to a project");
  });
});

describe("isPublicSample", () => {
  it("is public only through a published project", () => {
    const projects = [
      { id: MONSOON_ID, published_at: "2026-09-12T11:00:00+05:30" },
      { id: KOLAM_ID, published_at: null },
    ];
    expect(isPublicSample(SAMPLES[0], projects)).toBe(true);
    expect(isPublicSample(SAMPLES[5], projects)).toBe(false);
    expect(isPublicSample(SAMPLES[3], projects)).toBe(false);
    expect(isPublicSample(SAMPLES[0], [])).toBe(false);
  });
});
