import { describe, expect, it } from "vitest";
import { ambiguityIn, craftKeys, craftSpellingsIn, expansionsFor, isCraftTerm, isKnownSpelling, mentionsCraft, periodIn, phrasesIn, placeIn, planTerms, spellingsIn, spellingsOf, topicWordsOf } from "./aliases";

describe("spellings", () => {
  it("find a craft however it is written", () => {
    expect(spellingsIn("Kanjivaram border ideas")[0][0]).toBe("kanchipuram");
    expect(spellingsOf("ajrak")).toEqual(["ajrak", "ajrakh", "ajarakh"]);
    expect(isKnownSpelling("conjeeveram", "Kancheepuram silk")).toBe(true);
    expect(isKnownSpelling("silk", "Kanchipuram silk")).toBe(false);
  });

  it("tell a craft from a general topic", () => {
    expect(isCraftTerm("toda")).toBe(true);
    expect(isCraftTerm("zero waste")).toBe(false);
    expect(craftSpellingsIn("zero waste toda shawl").map((group) => group[0])).toEqual(["toda"]);
  });

  it("widen a topic without people's names", () => {
    expect(expansionsFor("1970s workwear")).toContain("boiler suit");
    expect(expansionsFor("Ajrak hanging")).toContain("resist printing");
  });

  it("show each thing once in Looking for", () => {
    expect(planTerms(["ajrakh", "ajrak", "ajarakh"], ["block printing", "indigo", "madder", "Kutch"])).toEqual(["ajrakh", "block printing", "indigo", "madder"]);
  });
});

describe("ambiguous terms", () => {
  it("ask about Chettinad, boro and khadi only when nothing settles them", () => {
    expect(ambiguityIn("Chettinad references for my brief")?.options).toContain("Athangudi tiles");
    expect(ambiguityIn("Chettinad cotton saris")).toBeNull();
    expect(ambiguityIn("boro for a denim story")?.term).toBe("boro");
    expect(ambiguityIn("Japanese boro mending")).toBeNull();
    expect(ambiguityIn("khadi")?.term).toBe("khadi");
    expect(ambiguityIn("khadi handspun yarn")).toBeNull();
  });
});

describe("periods, places and phrases", () => {
  it("read decades, centuries and ranges", () => {
    expect(periodIn("1970s workwear")).toEqual({ from: 1970, to: 1979 });
    expect(periodIn("70s denim")).toEqual({ from: 1970, to: 1979 });
    expect(periodIn("19th century chintz")).toEqual({ from: 1800, to: 1899 });
    expect(periodIn("saris from 1940 to 1960")).toEqual({ from: 1940, to: 1960 });
    expect(periodIn("ajrakh")).toBeNull();
  });

  it("find places and keep phrases whole", () => {
    expect(placeIn("handlooms of Tamil Nadu")?.name).toBe("Tamil Nadu");
    expect(phrasesIn("zero waste pattern cutting")).toEqual(["pattern cutting", "zero waste"]);
    expect(topicWordsOf("How is ajrakh printed in the 1970s?")).toEqual(["ajrakh", "printed"]);
  });
});

describe("curated crafts", () => {
  it("are known by their distinctive words", () => {
    expect(craftKeys("Kanchipuram silk weaving", ["Kanjivaram"])).toEqual(["kanchipuram", "kanjivaram"]);
    expect(craftKeys("Kovai Kora cotton", [])).toEqual(["kovai kora"]);
    expect(mentionsCraft("korvai on a Kanchipuram sari", "Kanchipuram silk weaving", [])).toBe(true);
    expect(mentionsCraft("silk saris", "Kanchipuram silk weaving", [])).toBe(false);
    expect(mentionsCraft("Indian textiles", "Indian embroidery (overview)", [])).toBe(false);
  });
});
