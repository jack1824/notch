import { describe, expect, it } from "vitest";
import { hasContext, isCopySite, isLowSignalVenue, isNoise, isShop, isShopPage, isSocial, mayRead, outOfPeriod, relevant } from "./relevance";
import { plan } from "./test-fixtures";
import type { ResourceDraft } from "./types";

function card(over: Partial<ResourceDraft> = {}): ResourceDraft {
  return {
    ref: "test:1",
    source: "met",
    sourceName: "Test",
    kind: "object",
    tier: "museum",
    access: "free",
    title: "Test ajrakh cloth",
    makers: [],
    date: null,
    dateRange: null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: "Test",
    licence: { code: "CC0", label: "CC0", url: null, imageUse: "open" },
    designNote: null,
    image: null,
    pageUrl: "https://example.org/notch-fixtures/1",
    snippet: null,
    extra: null,
    readable: false,
    retrievedAt: "2026-10-03T00:00:00Z",
    cacheUntil: "2026-10-10T00:00:00Z",
    ...over,
  };
}

describe("relevance", () => {
  it("drops the Met's loose matches and AIC's filler: a card must carry a must-term (any spelling)", () => {
    const kept = relevant([card(), card({ ref: "test:2", title: "Lou Block" }), card({ ref: "test:3", title: "Ajrak hanging" })], plan());
    expect(kept.map((draft) => draft.ref)).toEqual(["test:1", "test:3"]);
  });

  it("trusts a precise source's own search", () => {
    expect(relevant([card({ title: "Hanging" })], plan(), { trusted: new Set(["test:1"]) })).toHaveLength(1);
  });

  it("never shows document-dump sites, where copies may be pirated", () => {
    expect(isCopySite("https://www.scribd.com/document/1/AJRAKH")).toBe(true);
    expect(isCopySite("https://example.org/ajrakh")).toBe(false);
    expect(relevant([card({ source: "web", tier: "web", kind: "text", pageUrl: "https://www.scribd.com/document/1/AJRAKH" })], plan())).toEqual([]);
  });

  it("drops shop pages", () => {
    expect(isShop("https://www.amazon.in/ajrakh-dupatta/dp/1", "")).toBe(true);
    expect(isShop("https://example.org/products/ajrakh", "")).toBe(true);
    expect(isShop("https://example.org/blog/ajrakh", "Ajrakh dupatta ₹1,499")).toBe(true);
    expect(isShop("https://example.org/blog/ajrakh", "A history of ajrakh")).toBe(false);
  });

  it("drops social posts from web results (a seller's post is not a source)", () => {
    expect(isSocial("https://www.tiktok.com/@test/video/1")).toBe(true);
    expect(isSocial("https://example.org/notch-fixtures/1")).toBe(false);
    const post = card({ source: "web", tier: "web", kind: "text", title: "Test Kanchipuram silk korvai saree", pageUrl: "https://www.tiktok.com/@test/video/1", snippet: "Test korvai saree. Installment plans available." });
    expect(relevant([post], plan({ mustTerms: ["korvai"] }))).toEqual([]);
    expect(isShop("https://example.org/notch-fixtures/x", "Test saree. Payment flexibility: installment plans.")).toBe(true);
  });

  // Synthetic page texts in the shapes the live runs met (a listing, a retailer's blog, a maker's
  // catalogue homepage, a store blog's empty cart), and documentation pages that must still be read.
  const SHOP_PAGES = {
    listing: "Test Kanjivaram sarees\nShowing 1–20 of 121 results\nTest saree ₹15,197\nTest saree ₹9,999\nSold out",
    retailerBlog: "shop\nbest buy\nHow to identify a pure test silk saree\nShop By Fabric\nAuthentic sarees start from approximately Rs. 8,000 and can reach Rs. 2,00,000.",
    makerCatalogue: "Test block print\nHome\nAbout Us\nProcess\nProducts\nFabrics\nStoles\nDupattas\nSarees\nWorkshop\nHistory of test ajrakh",
    storeBlog: "Shop\nTees\nThe story of test workwear\nYour cart is currently empty.\nShipping, taxes, and discount codes calculated at checkout.",
    marketplaceBlog: "INR\nAccount\nWishlist\nCart\nMy Cart\n(0)\nThe evolution of test embroidery",
    weaveShop: "COD Available in India\nWorldwide Shipping Available\nNEW ARRIVALS\nSHOP BY FABRIC\nTest ajrakh natural dye",
    fabricShopGuide: "Home\nFabric\nHaberdashery\n0\nNo products in the basket.\nReturn to shop\n£2.99 P&P for orders under £35\nA test zero waste pattern guide",
    designerShop: "Free worldwide shipping on orders over €250\n€0,00\nShop\nTest zero waste tee tutorial\nPowered by Shopify",
  };
  const DOCUMENT_PAGES = {
    museumRecord: "Test textile\nObject details\nCategories Textiles\nThis cloth was printed with a resist and dyed in indigo. Shop\nV&A Shop",
    craftSiteWithCheckout: "Home\nTest ajrakh\nSubmit Review\nCheckout\nTest ajrakh is an elaborate block printing technique.",
    patentPage: "Method of weaving test saree\nRenewal Amount ₹800\nRenewal Amount ₹2,400\nThe present invention proposes a method of weaving.",
    article: "Test zero waste pattern cutting\nZero waste pattern cutting plans every piece so that no fabric is left over.",
    podcast: "Home\nEpisodes\nPatreon\nTest episode: zero waste sewing\nSupport us from $5 a month, or $10 for bonus episodes.",
  };

  it("tells a page that sells from its read text: one cart or listing line, or two signs", () => {
    for (const [name, text] of Object.entries(SHOP_PAGES)) expect([name, isShopPage(text)]).toEqual([name, true]);
    for (const [name, text] of Object.entries(DOCUMENT_PAGES)) expect([name, isShopPage(text)]).toEqual([name, false]);
  });

  it("drops a paper that only shares the place's name with the question (a Kanchipuram pathology paper)", () => {
    const p = plan({ mustTerms: ["kanchipuram", "korvai"], expandTerms: ["silk", "silk sari", "Kanchipuram silk", "handloom", "Kanchipuram"], place: "Kanchipuram" });
    const paper = (title: string) =>
      card({ source: "crossref", tier: "scholarly", kind: "paper", title, extra: { type: "paper", authors: [], year: 2018, venue: "Test journal of clinical research", doi: "10.1/test", workType: "Journal article", cite: { apa: "", harvard: "" } } });
    const medical = paper("Cytomorphological pattern of test lymphadenopathy in a care centre in Kanchipuram");
    const weaving = paper("Test study of silk weaving clusters in Kanchipuram");
    const korvai = paper("Test korvai technique");
    expect(relevant([medical, weaving, korvai], p).map((draft) => draft.title)).toEqual(["Test study of silk weaving clusters in Kanchipuram", "Test korvai technique"]);
    // A craft term that names a place ("Kutch embroidery") is a topic, not a place.
    expect(relevant([paper("Test Kutch embroidery motifs")], plan({ mustTerms: ["kutch embroidery"], place: "Kutch" }))).toHaveLength(1);
  });

  it("drops chicken curry for Chettinad, rice for boro", () => {
    const chettinad = plan({ mustTerms: ["chettinad"] });
    expect(isNoise(card({ title: "Chettinad chicken curry recipe" }), chettinad)).toBe(true);
    expect(isNoise(card({ title: "Chettinad mansion doorway" }), chettinad)).toBe(false);
  });

  it("asks community pictures on a general topic to be about textiles; a craft's name is enough on its own", () => {
    const zeroWaste = plan({ mustTerms: ["zero waste"], expandTerms: ["pattern cutting"] });
    expect(hasContext(card({ title: "Zero waste shop", tier: "community" }), zeroWaste, "zero waste pattern cutting")).toBe(false);
    expect(hasContext(card({ title: "Zero waste vest pattern", tier: "community" }), zeroWaste, "zero waste pattern cutting")).toBe(true);
    expect(hasContext(card({ title: "Toda men and women", tier: "community" }), plan({ mustTerms: ["toda"] }), "Toda embroidery")).toBe(true);
  });

  it("drops objects and pictures from well outside the period asked, but never a paper written later", () => {
    const seventies = plan({ mustTerms: ["workwear"], dateFrom: 1970, dateTo: 1979 });
    expect(outOfPeriod(card({ dateRange: { from: 2009, to: 2009 } }), seventies)).toBe(true);
    expect(outOfPeriod(card({ dateRange: { from: 1984, to: 1984 } }), seventies)).toBe(false);
    expect(outOfPeriod(card({ kind: "paper", dateRange: { from: 2020, to: 2020 } }), seventies)).toBe(false);
  });

  it("ranks low-signal journals down (never labelled) and never reads do-not-read hosts", () => {
    expect(isLowSignalVenue("International Journal of Scientific Research in Test")).toBe(true);
    expect(isLowSignalVenue("Textile History")).toBe(false);
    expect(mayRead("https://www.sahapedia.org/x")).toBe(false);
    expect(mayRead("https://dsource.in/resource/x")).toBe(false);
    expect(mayRead("https://example.org/x")).toBe(true);
  });
});
