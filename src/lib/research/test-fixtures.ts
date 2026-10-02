import type { CraftSourceRow, ResearchPlace } from "../types";
import type { HttpDeps } from "./http";
import { memoryBudget, memoryCache } from "./cache";
import type { ResearchPlan } from "./types";

// Test fixtures for the research agent (tests only; never imported by the app). Each source's
// answer has that API's real structure, with made-up records: titles, makers and texts are
// test values ("Test ..."), never claims about real objects. The V&A's are wholly synthetic,
// because its API content may not be kept longer than four weeks. Picture addresses keep each
// source's real image host, so the hotlink and save allowlists are exercised.

export const NOW = Date.parse("2026-10-03T10:00:00+05:30");

export function plan(over: Partial<ResearchPlan> = {}): ResearchPlan {
  return {
    topic: "ajrakh",
    restated: "Ajrakh for a resort print story",
    intent: ["craft", "technique"],
    mustTerms: ["ajrakh"],
    expandTerms: ["resist printing", "indigo", "Kutch"],
    place: null,
    dateFrom: null,
    dateTo: null,
    queries: { museums: "ajrakh", images: "ajrakh printing", scholarly: "ajrakh block printing", books: "ajrakh", encyclopedia: "ajrakh", video: null, web: "ajrakh craft documentation" },
    clarify: null,
    covers: ["how ajrakh is printed"],
    by: "model",
    ...over,
  };
}

export const VAM_SEARCH = {
  info: { record_count: 2 },
  records: [
    {
      systemNumber: "O900001",
      accessionNumber: "TEST.1-2026",
      objectType: "Ajrakh process sample",
      _primaryTitle: "",
      _primaryMaker: { name: "Test Printer One", association: "made" },
      _primaryDate: "2006",
      _primaryPlace: "Gujarat",
      _images: { _iiif_image_base_url: "https://framemark.vam.ac.uk/collections/TEST0001/" },
    },
    {
      systemNumber: "O900002",
      accessionNumber: "TEST.2-2026",
      objectType: "Hanging",
      _primaryTitle: "Test hanging",
      _primaryMaker: { name: "Unknown", association: "" },
      _primaryDate: "ca. 1855",
      _primaryPlace: "Sindh",
      _images: { _iiif_image_base_url: "https://framemark.vam.ac.uk/collections/TEST0002/" },
    },
  ],
};

export const MET_SEARCH = { total: 3, objectIDs: [900101, 900102, 900103] };

export const MET_OBJECTS: Record<number, unknown> = {
  900101: {
    objectID: 900101,
    isPublicDomain: true,
    primaryImage: "https://images.metmuseum.org/CRDImages/test/original/TEST-1.jpg",
    primaryImageSmall: "https://images.metmuseum.org/CRDImages/test/web-large/TEST-1.jpg",
    title: "Test ajrakh cloth",
    artistDisplayName: "",
    objectDate: "19th century",
    objectBeginDate: 1800,
    objectEndDate: 1899,
    culture: "India, Gujarat",
    country: "India",
    medium: "Cotton, mordant and resist dyed",
    classification: "Textiles-Printed",
    objectName: "Textile",
    creditLine: "Test Fund, 1908",
    accessionNumber: "08.900.1",
    objectURL: "https://www.metmuseum.org/art/collection/search/900101",
    tags: [{ term: "Flowers" }],
  },
  900102: {
    objectID: 900102,
    isPublicDomain: false,
    primaryImage: "",
    primaryImageSmall: "",
    title: "Lou Block, test print",
    artistDisplayName: "Test Artist",
    objectDate: "1970",
    objectBeginDate: 1970,
    objectEndDate: 1970,
    culture: "",
    country: "",
    medium: "Woodcut",
    classification: "Prints",
    objectName: "Print",
    creditLine: "Test Gift, 1990",
    accessionNumber: "90.900.2",
    objectURL: "https://www.metmuseum.org/art/collection/search/900102",
    tags: [],
  },
};

export const CMA_SEARCH = {
  info: { total: 1 },
  data: [
    {
      id: 900201,
      accession_number: "2026.900",
      share_license_status: "CC0",
      title: "Test chintz with ajrakh-style border",
      creation_date: "1700s",
      creation_date_earliest: 1700,
      creation_date_latest: 1799,
      culture: ["India, Coromandel Coast, 18th century"],
      technique: "cotton; mordant painting and resist dyeing",
      type: "Textile",
      url: "https://clevelandart.org/art/2026.900",
      images: { web: { url: "https://openaccess-cdn.clevelandart.org/2026.900/2026.900_web.jpg", width: "800", height: "1000" } },
      description:
        "This test textile shows how ajrakh printers layer resist and mordant. The red ground comes from madder and the blue from indigo, and the printers wash the cloth in the river between the stages so that the colours stay clear and bright.",
      creditline: "Test Purchase Fund",
      creators: [],
    },
  ],
};

export const WIKI_SEARCH = {
  pages: [
    { id: 1, key: "Ajrak", title: "Ajrak", excerpt: "<span class=\"searchmatch\">Ajrak</span> is a test form of block printing", description: "Form of blockprinting (test)" },
    { id: 2, key: "Ajrak_(disambiguation)", title: "Ajrak (disambiguation)", excerpt: "", description: "Disambiguation page" },
    { id: 3, key: "Lou_Reed", title: "Lou Reed", excerpt: "musician", description: "American musician" },
  ],
};

export const WIKI_EXTRACT = {
  query: {
    pages: [
      {
        pageid: 1,
        title: "Ajrak",
        extract:
          "Ajrak is a test form of textile block printing used in this fixture. In the test village the printers carve teak blocks by hand and print a resist paste of clay and lime onto the cloth before it goes into the indigo vat. The fixture says the cloth is printed and dyed several times over many days, and that the patterns come from geometry and stars. Each stage of printing, dyeing and washing changes the colour of the cloth a little more until the final design appears on both sides of the fabric.",
      },
    ],
  },
};

export const COMMONS_QUERY = {
  query: {
    pages: [
      {
        pageid: 900301,
        index: 1,
        title: "File:Test ajrakh printing blocks.jpg",
        imageinfo: [
          {
            thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/t/te/Test_ajrakh.jpg/960px-Test_ajrakh.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo",
            thumbwidth: 960,
            thumbheight: 640,
            url: "https://upload.wikimedia.org/wikipedia/commons/t/te/Test_ajrakh.jpg",
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Test_ajrakh_printing_blocks.jpg",
            extmetadata: {
              Artist: { value: "<a href=\"//commons.wikimedia.org/wiki/User:Test\">Test Photographer</a>" },
              LicenseShortName: { value: "CC BY-SA 4.0" },
              LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" },
              ImageDescription: { value: "Test ajrakh printing blocks in a workshop" },
              DateTimeOriginal: { value: "2020-05-15" },
            },
          },
        ],
      },
      {
        pageid: 900302,
        index: 2,
        title: "File:Test ajrakh shop sign.jpg",
        imageinfo: [
          {
            thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/t/tf/Test_sign.jpg/960px-Test_sign.jpg",
            thumbwidth: 960,
            thumbheight: 640,
            descriptionurl: "https://commons.wikimedia.org/wiki/File:Test_ajrakh_shop_sign.jpg",
            extmetadata: {
              Artist: { value: "Test Uploader" },
              LicenseShortName: { value: "All rights reserved" },
              ImageDescription: { value: "Test sign" },
            },
          },
        ],
      },
    ],
  },
};

export const OPENLIBRARY_SEARCH = {
  numFound: 2,
  docs: [
    {
      key: "/works/OL900001W",
      title: "Test ajrakh and related techniques",
      author_name: ["Test Author"],
      first_publish_year: 1983,
      publisher: ["Test Press"],
      isbn: ["9780000000002"],
      cover_i: 900001,
      ebook_access: "borrowable",
      edition_count: 2,
      subject: ["Textile printing", "Ajrakh"],
    },
    { key: "/works/OL900002W", title: "The Story of a Test Committee", author_name: ["Someone"], first_publish_year: 2000, subject: ["Politics"] },
  ],
};

export const CROSSREF_WORKS = {
  status: "ok",
  message: {
    items: [
      {
        DOI: "10.9999/test.ajrakh.1",
        title: ["Test study of ajrakh printing in Kutch"],
        author: [
          { given: "Test", family: "Author" },
          { given: "Second", family: "Writer" },
        ],
        issued: { "date-parts": [[2016]] },
        "container-title": ["Test Textile History"],
        type: "journal-article",
        volume: "47",
        issue: "2",
        page: "149-172",
        publisher: "Test Publisher",
        license: [{ URL: "https://creativecommons.org/licenses/by/4.0" }],
        abstract:
          "<jats:p>This test abstract describes ajrakh printing as a sequence of resist and mordant stages, followed by indigo and madder dyeing, and asks how the printers' cooperative changed the craft for new markets.</jats:p>",
      },
      { DOI: "10.9999/test.standard", title: ["Specification for test cloth"], type: "standard", issued: { "date-parts": [[2020]] } },
      { DOI: "10.9999/test.health", title: ["Tobacco use among ajrakh workers"], type: "journal-article", issued: { "date-parts": [[2017]] } },
      { DOI: "10.9999/test.dict", title: ["ajrakh, n."], type: "reference-entry", issued: { "date-parts": [[2023]] } },
    ],
  },
};

export const TAVILY_RESULTS = {
  query: "ajrakh craft documentation",
  results: [
    { url: "https://example.org/notch-fixtures/ajrakh-craft?utm_source=x", title: "Test ajrakh craft documentation", content: "Test page about ajrakh printing and its stages of resist printing.", score: 0.9 },
    { url: "https://example.org/products/ajrakh-dupatta", title: "Buy ajrakh dupatta", content: "Ajrakh dupatta ₹1,499 add to cart", score: 0.8 },
    { url: "https://www.sahapedia.org/test-ajrakh", title: "Test ajrakh essay", content: "Test essay on ajrakh printers and the craft.", score: 0.7 },
  ],
};

export const YOUTUBE_SEARCH = {
  items: [
    {
      id: { videoId: "testVid0001" },
      snippet: {
        title: "Test ajrakh printing process &amp; dyeing",
        channelTitle: "Test Craft Channel",
        publishedAt: "2021-03-04T00:00:00Z",
        description: "Test video of ajrakh printing.",
        thumbnails: { high: { url: "https://i.ytimg.com/vi/testVid0001/hqdefault.jpg" } },
      },
    },
  ],
};

export const EUROPEANA_SEARCH = {
  items: [
    {
      id: "/9200/test_ajrakh",
      title: ["Test ajrakh print"],
      guid: "https://www.europeana.eu/item/9200/test_ajrakh?utm_source=api",
      rights: ["http://creativecommons.org/publicdomain/zero/1.0/"],
      dataProvider: ["Test Museum"],
      dcCreator: ["http://data.europeana.eu/agent/1", "Test Maker"],
      year: ["1880"],
      edmPreview: ["https://api.europeana.eu/thumbnail/v2/url.json?uri=test&type=IMAGE"],
    },
  ],
};

export const OPENVERSE_RESULTS = {
  results: [
    {
      id: "00000000-test-0000-0000-000000000001",
      title: "Test ajrakh at a workshop",
      creator: "Test Flickr User",
      license: "by",
      license_version: "2.0",
      license_url: "https://creativecommons.org/licenses/by/2.0/",
      foreign_landing_url: "https://www.flickr.com/photos/test/900401",
      thumbnail: "https://api.openverse.org/v1/images/00000000-test/thumb/",
      attribution: '"Test ajrakh at a workshop" by Test Flickr User is licensed under CC BY 2.0.',
      source: "flickr",
      width: 1024,
      height: 768,
    },
  ],
};

/** A curated row as the store holds it (test values). */
export function craftRow(over: Partial<CraftSourceRow> = {}): CraftSourceRow {
  return {
    id: "test-ajrakh-1",
    craft: "Ajrakh",
    aliases: ["Ajrak", "Kutch Ajrakh"],
    region: "Gujarat",
    title: "Test ajrakh source",
    url: "https://example.org/notch-fixtures/ajrakh-source",
    publisher: "Notch test fixture",
    kind: "article",
    passage:
      "In this test passage the dyer block-prints resist paste on the areas to remain white, and mordant pastes to fix the colour on the areas to be dyed red or black.",
    page: null,
    licence: "Test fixture, not a source",
    terms_note: null,
    use: "quote",
    status: "live",
    flags: [],
    conflict_group: null,
    notes: null,
    gi_facts: null,
    checked_on: "2026-10-02",
    first_checked_on: "2026-10-02",
    reviewed_by: null,
    reviewed_on: null,
    ...over,
  };
}

export const PLACES: ResearchPlace[] = [
  {
    id: "test-chennai-museum",
    name: "Test Chennai textile museum",
    city: "Chennai",
    crafts: ["Kanchipuram silk weaving"],
    regions: ["Tamil Nadu"],
    topics: ["textiles", "museum"],
    what_is_there: "A test collection of textiles.",
    access_rules: null,
    contact_url: null,
    source_url: "https://example.org/notch-fixtures/place-1",
    checked_on: "2026-10-02",
  },
  {
    id: "test-ahmedabad-museum",
    name: "Test Ahmedabad textile museum",
    city: "Ahmedabad",
    crafts: [],
    regions: ["Gujarat", "India"],
    topics: ["textiles", "museum"],
    what_is_there: "A test museum of textiles.",
    access_rules: "By test booking only.",
    contact_url: null,
    source_url: "https://example.org/notch-fixtures/place-2",
    checked_on: "2026-10-02",
  },
];

/** Answers by host and path, like the real APIs: the routes the adapters call. */
export type Route = (url: URL, init?: RequestInit) => unknown | Response | undefined;

export function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
}

export const ROUTES: Record<string, Route> = {
  "api.vam.ac.uk": () => VAM_SEARCH,
  "collectionapi.metmuseum.org": (url) => {
    const object = /\/objects\/(\d+)$/.exec(url.pathname);
    if (object) return MET_OBJECTS[Number(object[1])] ?? new Response("not found", { status: 404 });
    return MET_SEARCH;
  },
  "openaccess-api.clevelandart.org": () => CMA_SEARCH,
  "en.wikipedia.org": (url) => (url.pathname.includes("/search/page") ? WIKI_SEARCH : WIKI_EXTRACT),
  "commons.wikimedia.org": () => COMMONS_QUERY,
  "openlibrary.org": () => OPENLIBRARY_SEARCH,
  "api.crossref.org": () => CROSSREF_WORKS,
  "api.tavily.com": () => TAVILY_RESULTS,
  "www.googleapis.com": () => YOUTUBE_SEARCH,
  "api.europeana.eu": () => EUROPEANA_SEARCH,
  "api.openverse.org": (url) => (url.pathname.includes("auth_tokens") ? { access_token: "test-token", expires_in: 3600 } : OPENVERSE_RESULTS),
};

/** A fetch that answers from ROUTES (overridable per host) and records every call. */
export function fakeFetch(overrides: Record<string, Route> = {}): typeof fetch & { calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = [];
  const routes = { ...ROUTES, ...overrides };
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.href, init });
    if (init?.signal?.aborted) throw new DOMException("aborted", "AbortError");
    const route = routes[url.hostname];
    if (!route) return new Response("no route", { status: 404 });
    const answer = await route(url, init);
    if (answer instanceof Response) return answer;
    if (answer === undefined) return new Response("no answer", { status: 404 });
    const response = json(answer);
    Object.defineProperty(response, "url", { value: url.href });
    return response;
  }) as typeof fetch & { calls: { url: string; init?: RequestInit }[] };
  fn.calls = calls;
  return fn;
}

export function httpDeps(fetchImpl: typeof fetch = fakeFetch(), now = NOW): HttpDeps {
  return { fetch: fetchImpl, now: () => now, sleep: async () => undefined, cache: memoryCache(() => now), budget: memoryBudget(() => now), contact: "https://github.com/jack1824/notch" };
}
