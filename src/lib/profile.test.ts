import { describe, expect, it } from "vitest";
import { profiles } from "./mock";
import { aboutFacts } from "./profile";

function profileOf(username: string) {
  const profile = profiles.find((candidate) => candidate.username === username);
  if (!profile) throw new Error(`No mock profile ${username}`);
  return profile;
}

describe("aboutFacts", () => {
  it("lists the discipline, year, city and availability in that order", () => {
    expect(aboutFacts(profileOf("aditirao"))).toEqual([
      "Textile design",
      "Final year",
      "Based in Chennai",
      "Open to internships from January",
    ]);
    expect(aboutFacts(profileOf("meeraiyer"))).toEqual([
      "Knitwear design",
      "Final year",
      "Based in Bengaluru",
    ]);
  });

  it("gives no facts when there is only one", () => {
    // Rhea has only her discipline; Kabir has his discipline and year, so he gets both.
    expect(aboutFacts(profileOf("rheadsouza"))).toEqual([]);
    expect(aboutFacts(profileOf("kabirmenon"))).toEqual(["Fashion design", "Final year"]);
  });
});
