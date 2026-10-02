import { describe, expect, it } from "vitest";
import { cardLabel, checkedLabel, dataLine, drawerPick, noResultsLine, saveLabel, silentLine, sourceLine, workingLine } from "./labels";
import type { Resource } from "./types";

function resource(id: string, image: boolean, kind: Resource["kind"] = "object"): Resource {
  return {
    id: id as Resource["id"],
    score: 1,
    ref: id,
    source: "met",
    sourceName: "Test",
    kind,
    tier: "museum",
    access: "free",
    title: id,
    makers: [],
    date: "1855",
    dateRange: null,
    place: "Sindh",
    techniques: [],
    materials: [],
    creditLine: "",
    licence: { code: "CC0", label: "CC0", url: null, imageUse: "open" },
    designNote: null,
    image: image ? { display: "https://images.metmuseum.org/x.jpg", thumb: "https://images.metmuseum.org/x.jpg", width: null, height: null, hotlinkOnly: false, saveVia: "api_image", saveSrc: null } : null,
    pageUrl: "https://example.org/notch-fixtures/x",
    snippet: null,
    extra: { type: "object", objectType: null, accession: "IS.1", culture: null },
    readable: false,
    retrievedAt: "",
    cacheUntil: "",
  };
}

describe("labels", () => {
  it("say what each card is and where it stands", () => {
    expect(cardLabel({ kind: "image", tier: "community", extra: null })).toBe("Photo, community upload");
    expect(cardLabel({ kind: "craft", tier: "craft_list", extra: { type: "craft", craft: "x", region: "y", quote: null, gi: { a: "1" }, conflictNote: null, checkedOn: "", page: null, howToCredit: "" } })).toBe(
      "GI registry, applicant's statement",
    );
    expect(dataLine(resource("R1", false))).toBe("1855, Sindh, IS.1");
  });

  it("put progress in real words", () => {
    expect(workingLine("searching", { sources: 9 })).toBe("Searching 9 sources");
    expect(workingLine("writing", { passages: 1 })).toBe("Writing the answer from 1 passage");
    expect(sourceLine({ source: "met", label: "The Met", status: "error", count: 0, ms: 1 })).toBe("The Met did not answer");
    expect(silentLine(["The Met", "Open Library", "Openverse"])).toBe("3 sources did not answer: The Met, Open Library and Openverse.");
    expect(silentLine([])).toBeNull();
    expect(noResultsLine("boro", 9)).toBe('Nothing found in 9 sources for "boro".');
    expect(checkedLabel("2026-10-03")).toBe("Checked 3 Oct 2026");
  });

  it("let pictures lead the drawer, four at most, and keep link-outs out of the grid", () => {
    const list = [resource("R1", false), resource("R2", true), resource("R3", false), resource("R4", true), resource("R5", true), resource("R6", true), resource("R7", true), resource("R8", false, "search_link")];
    expect(drawerPick(list).map((card) => card.id)).toEqual(["R2", "R4", "R5", "R6", "R1", "R3"]);
  });
});

describe("saveLabel", () => {
  it("says what a save keeps: a link for papers, books, text and craft rows, the picture when a craft row has its record's", () => {
    expect(saveLabel(resource("R1", true))).toBe("Save");
    expect(saveLabel(resource("R2", false, "paper"))).toBe("Save link");
    expect(saveLabel(resource("R3", false, "craft"))).toBe("Save link");
    expect(saveLabel(resource("R4", true, "craft"))).toBe("Save");
  });
});
