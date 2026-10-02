import type { CraftSourceRow, ResearchPlace } from "../types";
import curated from "./craft-sources.json";

// The research agent's starting rows (docs/DATA_MODEL.md, craft_sources and research_places;
// the research's judge report §8), seeded at step 3 into every store.
//
// craft-sources.json is the curated reading list: 100 passages a person checked against
// their pages on 2026-10-02 and 03 (GI registry entries, V&A records, Wikipedia, Sahapedia,
// government reports, articles). Its rows are:
// - live, quote (86): sent and quoted.
// - live, link_only (3, Global InCH): its terms forbid storing the text, so no passage is
//   kept, here or in the store; only the link and the curator's note.
// - held (11, D'source): spam was found injected on the site, so they stay out of the store
//   until that is reported and fixed (the user's call). They stay in the file so releasing
//   them is a status change.
// Six disagreements are grouped by conflict_group (the curation report's "Places where
// sources disagree"), so the agent sends both sides and never picks one. Where one side is
// held or a page not on the list, the live row's notes say what that side says, and
// craftSourceConflicts (src/lib/store/edits-research.ts) reports the group as one-sided; a
// group with nothing live to show (kanchipuram-weaver-counts, whose numbers are only in the
// held D'source row) waits for its rows' release. Faculty review (reviewed_by, reviewed_on)
// comes later.
//
// Places hold only facts verified on a page the row cites. Left out because the research had
// them only from search summaries: Roja Muthiah Research Library's holdings, the Government
// Museum in Egmore, the Kalakshetra Weaving Centre's 1937 date and the Calico Museum's photo
// ban.

/** Every curated row, held ones included. */
export const CURATED_CRAFT_SOURCES = curated as CraftSourceRow[];

/** The rows a store holds: every row that is not held. */
export function seedCraftSources(): CraftSourceRow[] {
  return structuredClone(CURATED_CRAFT_SOURCES.filter((row) => row.status !== "held"));
}

export const RESEARCH_PLACES: readonly ResearchPlace[] = [
  {
    id: "dakshinachitra",
    name: "DakshinaChitra",
    city: "Chennai",
    crafts: ["Madras checks"],
    regions: ["Tamil Nadu", "South India"],
    topics: ["textiles", "yardage", "ikat", "kalamkari", "museum", "library", "photographs"],
    what_is_there:
      "A living-history museum of South Indian arts and crafts at Muttukadu, on the East Coast Road. Its textiles include dhotis, lungis, saris, half saris and set mundu, and yardage such as Real Madras Handkerchief, ikat and kalamkari. The library has over 14,000 books and journals on South Indian arts, crafts and folklore, more than 1,00,000 photographs and census reports on crafts.",
    access_rules: null,
    contact_url: "https://www.dakshinachitra.net/",
    source_url: "https://en.wikipedia.org/wiki/DakshinaChitra",
    checked_on: "2026-10-03",
  },
  {
    id: "kalakshetra-craft-centre",
    name: "Kalakshetra Craft Centre",
    city: "Chennai",
    crafts: ["Kanchipuram silk weaving", "Srikalahasti Kalamkari", "Handloom weaving"],
    regions: ["Tamil Nadu"],
    topics: ["handloom", "kalamkari", "weaving", "saris"],
    what_is_there:
      "A handloom Weaving Centre where thirty looms weave saris in silk and cotton, and a Kalamkari Unit where printers and dyers still produce kalamkari fabrics, across from the main Kalakshetra campus.",
    access_rules: null,
    contact_url: "https://kalakshetra.in/craft-centre/",
    source_url: "https://kalakshetra.in/craft-centre/",
    checked_on: "2026-10-03",
  },
  {
    id: "weavers-service-centre-chennai",
    name: "Weavers' Service Centre, Chennai",
    city: "Chennai",
    crafts: ["Tamil Nadu handlooms (overview)", "Handloom weaving"],
    regions: ["Tamil Nadu"],
    topics: ["handloom", "weaving", "design"],
    what_is_there:
      "An office of the Weavers' Service Centre, under the Development Commissioner for Handlooms, which provides services for the development of the handloom sector in Tamil Nadu. It has offices in Chennai, Kancheepuram and Salem.",
    access_rules: null,
    contact_url: null,
    source_url: "https://tnhandlooms.tn.gov.in/english/pdf/policy-2.pdf",
    checked_on: "2026-10-02",
  },
  {
    id: "handloom-design-resource-centre-kancheepuram",
    name: "Handloom Design Resource Centre, Kancheepuram",
    city: "Kancheepuram",
    crafts: ["Kanchipuram silk weaving", "Tamil Nadu handlooms (overview)", "Handloom weaving"],
    regions: ["Tamil Nadu"],
    topics: ["handloom", "design", "archive"],
    what_is_there:
      "The Weavers' Service Centre's Handloom Design Resource Centre, which gives weavers, exporters, manufacturers and designers access to design repositories.",
    access_rules: null,
    contact_url: null,
    source_url: "https://tnhandlooms.tn.gov.in/english/pdf/policy-2.pdf",
    checked_on: "2026-10-02",
  },
  {
    id: "calico-museum",
    name: "Calico Museum of Textiles",
    city: "Ahmedabad",
    crafts: [],
    regions: ["Gujarat", "India"],
    topics: ["textiles", "museum"],
    what_is_there: "A museum of Indian textiles, seen on guided tours.",
    access_rules:
      "Open Thursday to Tuesday, by advance booking by email only. Morning tours take at most 25 people: 15 by group booking and 10 walk-in.",
    contact_url: null,
    source_url: "https://gujarattourism.com/central-zone/ahmedabad/calico-museum-of-textiles.html",
    checked_on: "2026-10-02",
  },
];

/** The places a store holds. */
export function seedResearchPlaces(): ResearchPlace[] {
  return structuredClone([...RESEARCH_PLACES]);
}
