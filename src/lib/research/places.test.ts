import { describe, expect, it } from "vitest";
import { matchPlaces } from "./places";
import { craftRow, PLACES, plan } from "./test-fixtures";

describe("matchPlaces", () => {
  it("chooses places by craft, region and topic, Chennai first, at most three", () => {
    const kanchipuram = craftRow({ craft: "Kanchipuram silk weaving", region: "Tamil Nadu" });
    const found = matchPlaces(PLACES, plan({ mustTerms: ["kanchipuram"] }), "Kanchipuram silk korvai", [kanchipuram]);
    expect(found.map((place) => place.id)).toEqual(["test-chennai-museum"]);
    expect(found[0]).toMatchObject({ city: "Chennai", sourceUrl: "https://example.org/notch-fixtures/place-1", checkedOn: "2026-10-02" });
  });

  it("shows a region's textile museum for a craft from that region, and nothing for a question with no place", () => {
    const ajrakh = craftRow();
    expect(matchPlaces(PLACES, plan(), "ajrakh", [ajrakh]).map((place) => place.id)).toEqual(["test-ahmedabad-museum"]);
    expect(matchPlaces(PLACES, plan({ mustTerms: ["workwear"], expandTerms: [] }), "1970s workwear", [])).toEqual([]);
  });
});
