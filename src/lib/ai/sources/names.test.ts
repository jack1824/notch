import { describe, expect, it } from "vitest";
import { capitalisedRuns, hasLink, inventedNames } from "./names";

describe("names in the model's own words", () => {
  it("finds runs of capitalised words, joined by small words, past a sentence's first word", () => {
    expect(capitalisedRuns("Contact the Chennai Handloom and Handicrafts Development Corporation for help.")).toEqual(["Chennai Handloom and Handicrafts Development Corporation"]);
    expect(capitalisedRuns("Ask the Bagru printers.")).toEqual([]);
  });

  it("flags an organisation the data never named (patch 04), not one it did", () => {
    const text = "Contact the Chennai Handloom and Handicrafts Development Corporation for a list of printers.";
    expect(inventedNames(text, "passages about dabu printing")).toEqual(["Chennai Handloom and Handicrafts Development Corporation"]);
    expect(inventedNames(text, "The Chennai Handloom and Handicrafts Development Corporation runs a scheme.")).toEqual([]);
  });

  it("leaves labels made of ordinary words alone", () => {
    expect(inventedNames("See the Archive Collections and Natural Dyes groups.", "")).toEqual([]);
    expect(inventedNames("Visit the Weavers' Service Centre in Chennai.", "Weavers' Service Centre, Chennai")).toEqual([]);
  });

  it("spots links and web addresses", () => {
    expect(hasLink("see https://x.example")).toBe(true);
    expect(hasLink("see www.example.org")).toBe(true);
    expect(hasLink("see example.org/page")).toBe(true);
    expect(hasLink("a 2.5 cm repeat")).toBe(false);
  });
});
