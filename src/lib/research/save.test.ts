import { describe, expect, it } from "vitest";
import { resourceSave } from "./save";
import type { Resource } from "./types";

const base: Resource = {
  id: "R1",
  score: 1,
  ref: "met:1",
  source: "met",
  sourceName: "The Metropolitan Museum of Art",
  kind: "object",
  tier: "museum",
  access: "free",
  title: "Test cloth",
  makers: [],
  date: null,
  dateRange: null,
  place: null,
  techniques: [],
  materials: [],
  creditLine: "Test cloth, Maker not recorded. The Metropolitan Museum of Art, Test Fund.",
  licence: { code: "CC0", label: "Public domain, CC0", url: null, imageUse: "open" },
  designNote: null,
  image: { display: "https://images.metmuseum.org/x.jpg", thumb: "https://images.metmuseum.org/x.jpg", width: null, height: null, hotlinkOnly: false, saveVia: "api_image", saveSrc: "https://images.metmuseum.org/x.jpg" },
  pageUrl: "https://www.metmuseum.org/art/collection/search/1",
  snippet: null,
  extra: null,
  readable: false,
  retrievedAt: "",
  cacheUntil: "",
};

describe("resourceSave", () => {
  it("keeps the record's page, title, publisher, credit, licence and reference, and the API's picture from its own hosts", () => {
    expect(resourceSave(base)).toEqual({
      fields: {
        url: "https://www.metmuseum.org/art/collection/search/1",
        title: "Test cloth",
        source_label: "The Metropolitan Museum of Art",
        credit: "Test cloth, Maker not recorded. The Metropolitan Museum of Art, Test Fund.",
        licence: "Public domain, CC0",
        source_ref: "met:1",
      },
      saveVia: "api_image",
      imageUrl: "https://images.metmuseum.org/x.jpg",
      imageHosts: ["images.metmuseum.org"],
    });
  });

  it("takes the V&A's picture through its page, keeps papers and books as links with the citation, and never fills the student's note", () => {
    const vam = resourceSave({ ...base, source: "vam", ref: "vam:O1", image: { ...base.image!, saveVia: "page_preview", saveSrc: null, hotlinkOnly: true } });
    expect(vam.saveVia).toBe("page_preview");
    expect(vam.imageUrl).toBeNull();
    const paper = resourceSave({
      ...base,
      source: "crossref",
      kind: "paper",
      image: null,
      extra: { type: "paper", authors: [], year: 2016, venue: null, doi: "10.9999/x", workType: "Journal article", cite: { apa: "Test APA citation.", harvard: "Test Harvard." } },
    });
    expect(paper.saveVia).toBe("link_only");
    expect(paper.fields.credit).toBe("Test APA citation.");
    expect(Object.keys(paper.fields)).not.toContain("note");
  });
});
