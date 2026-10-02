import { normalizeText } from "../ai/sources/quotes";
import { hasPhrase, isCraftTerm, KNOWN_PLACES, spellingsOf, TEXTILE_WORDS, topicWordsOf } from "./aliases";
import { haystack } from "./sources/shared";
import type { ResearchPlan, ResourceDraft } from "./types";

// What keeps off-topic and commercial results out of a run (the research judge report §2 and
// §3; archives report §3): a card is kept only when it carries one of the plan's must-terms
// (any spelling), because AIC pads empty searches with filler and the Met matches loosely
// ("ajrakh block print" led with "Lou Block"); shop pages are dropped; food, rice and drink
// results are dropped for the ambiguous terms that bring them; low-signal journals are ranked
// down without a label (the scholarly report found predatory journals near the top).

/** Domains that sell rather than document. */
export const SHOP_DOMAINS: readonly string[] = [
  "amazon.in",
  "amazon.com",
  "flipkart.com",
  "etsy.com",
  "myntra.com",
  "ajio.com",
  "meesho.com",
  "nykaafashion.com",
  "snapdeal.com",
  "indiamart.com",
  "tatacliq.com",
  "ebay.com",
  "aliexpress.com",
  "alibaba.com",
  "jaypore.com",
  "okhai.org",
];

/**
 * Document-dump and homework sites, where uploaded copies may be pirated (the needs report:
 * never link to pirated copies). Never searched and never shown.
 */
export const COPY_DOMAINS: readonly string[] = ["scribd.com", "pdfcoffee.com", "dokumen.pub", "documents.pub", "vdocuments.mx", "idoc.pub", "studocu.com", "coursehero.com", "dokumen.tips", "fliphtml5.com"];

/** Whether a page is on one of those sites. */
export function isCopySite(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return COPY_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return true;
  }
}

const SHOP_PATH = /\/(products?|collections|shop|store|cart|checkout|buy)(\/|$|\?)/i;
const PRICE = /(₹\s?\d|\brs\.?\s?\d|\binr\s?\d|\bmrp\b|add to cart|buy now|free shipping|shop now|cash on delivery|installment plans?|no[- ]cost emi|sold out)/i;

/** Social posts: neither documentation nor a citable source (sellers post there too). */
export const SOCIAL_DOMAINS: readonly string[] = ["tiktok.com", "instagram.com", "facebook.com", "x.com", "twitter.com", "threads.net", "pinterest.com", "pinterest.in", "linkedin.com"];

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

function onDomain(host: string, domains: readonly string[]): boolean {
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** Whether a web result is a shop page: a shop domain, a product path, or prices in its text. */
export function isShop(url: string, text: string): boolean {
  let host = "";
  let pathname = "";
  try {
    const parsed = new URL(url);
    host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    pathname = parsed.pathname;
  } catch {
    return true;
  }
  if (onDomain(host, SHOP_DOMAINS)) return true;
  return SHOP_PATH.test(pathname) || PRICE.test(text);
}

/** Whether a web result is a social post. */
export function isSocial(url: string): boolean {
  const host = hostOf(url);
  return host === null || onDomain(host, SOCIAL_DOMAINS);
}

// A page that sells, told from its read text (judge §2: filter on price and cart text). Search
// snippets are too short to show it: a retailer's blog post ("Shop by fabric", "Your cart is
// empty", "Rs. 8,000") reads like an article in 300 characters. One unmistakable cart or
// listing line is enough; otherwise two separate signs are needed, so a craft site with a
// "Checkout" link, or a patent page listing its renewal fees, is still read.

const SHOP_PAGE_LINES =
  /\b(your (shopping )?(cart|bag|basket) is (currently )?empty|you have no items in your (cart|bag|basket)|no products in the (cart|bag|basket)|return to shop|your (cart|bag|basket) \(\d+|my cart|view (cart|bag|basket)|close cart|visit cart|add to (cart|bag|basket)|powered by shopify|shipping, taxes,? and discount codes|showing \d+\s?[–-]\s?\d+ of \d+ results)\b/i;

const SHOP_PAGE_SIGNS: readonly RegExp[] = [
  /\bcheckout\b/i,
  /\bwishlist\b/i,
  /\b(sold out|in stock|out of stock)\b/i,
  /\bquick view\b/i,
  /\b(free|worldwide|international) shipping\b/i,
  /\b(cod available|cash on delivery)\b/i,
  /\b(new arrivals|ready to ship|best ?sellers|shop now|shop (the )?collection|shop by \w+)\b/i,
  /\b\d{1,2} ?% off\b/i,
  /\b(no[- ]cost emi|installment plans?)\b/i,
];

const PRICES = /(?:[₹£$€]|\brs\.?|\binr|\busd|\bgbp|\beur)\s?\d[\d,]*(?:\.\d+)?/gi;

/** Menu lines a shop's catalogue has, each a line on its own ("Sarees", "Dupattas", "Products"). */
const CATALOGUE = new Set([
  "products", "sarees", "saris", "dupattas", "stoles", "kurtas", "kurtis", "lehengas", "blouses", "fabrics", "accessories",
  "handbags", "jewellery", "jewelry", "home decor", "bedsheets", "tees", "t-shirts", "hoodies", "sweatshirts", "sweatpants",
  "outerwear", "dresses", "tops", "bottoms", "menswear", "womenswear", "new in", "gifts", "sale",
]);

/** Whether a read page sells: a cart or listing line, or two signs (prices, shipping, shop menus). */
export function isShopPage(text: string): boolean {
  if (SHOP_PAGE_LINES.test(text)) return true;
  let signs = SHOP_PAGE_SIGNS.filter((pattern) => pattern.test(text)).length;
  const prices = new Set((text.match(PRICES) ?? []).map((price) => price.replace(/\s/g, "").toLowerCase()));
  if (prices.size >= 2) signs += 1;
  const menu = new Set(
    text
      .split("\n")
      .map((line) => line.trim().toLowerCase())
      .filter((line) => CATALOGUE.has(line)),
  );
  if (menu.size >= 4) signs += 2;
  return signs >= 2;
}

/** The site of a page, for dropping every page of a site found to sell. */
export function siteKey(url: string): string | null {
  return hostOf(url);
}

/** Words that mark a result as off topic for an ambiguous term ("Chettinad" brings chicken curry). */
const NOISE: Readonly<Record<string, RegExp>> = {
  chettinad: /\b(chicken|curry|recipe|recipes|masala|biryani|cuisine|restaurant|kitchen|mutton|food)\b/i,
  boro: /\b(rice|paddy|cultivar|cultivars|farming|crop|yield)\b/i,
  khadi: /\b(drink|beverage|recipe|alcohol|brew)\b/i,
};

/** Whether a card is food, rice or drink noise for an ambiguous term the plan uses. */
export function isNoise(draft: ResourceDraft, plan: ResearchPlan): boolean {
  const text = `${draft.title} ${draft.snippet ?? ""}`;
  return Object.entries(NOISE).some(([term, pattern]) => plan.mustTerms.some((must) => hasPhrase(must, term)) && pattern.test(text));
}

/** Whether a card carries one of the plan's must-terms (any spelling) in what it shows. */
export function hasMustTerm(draft: ResourceDraft, plan: ResearchPlan): boolean {
  if (draft.source === "curated" || draft.source === "links") return true;
  const text = haystack(draft);
  return plan.mustTerms.some((term) => spellingsOf(term).some((spelling) => hasPhrase(text, spelling)));
}

/**
 * Whether a community picture or web page about a general topic ("zero waste", "workwear") is
 * about textiles or clothing: the topic word alone brings logos and shop fronts. A craft's name
 * (ajrakh, Toda) is distinctive on its own.
 */
export function hasContext(draft: ResourceDraft, plan: ResearchPlan, question: string): boolean {
  if (plan.mustTerms.some(isCraftTerm)) return true;
  const text = `${draft.title} ${draft.snippet ?? ""}`;
  const mustWords = new Set(plan.mustTerms.flatMap((term) => term.toLowerCase().split(/\s+/)));
  const context = [...TEXTILE_WORDS, ...plan.expandTerms, ...topicWordsOf(question).filter((word) => !mustWords.has(word))];
  return context.some((word) => hasPhrase(text, word));
}

/** Whether the only must-terms a card carries are place names ("Kanchipuram" in a pathology paper). */
export function placeOnly(draft: ResourceDraft, plan: ResearchPlan): boolean {
  const text = haystack(draft);
  const matched = plan.mustTerms.filter((term) => spellingsOf(term).some((spelling) => hasPhrase(text, spelling)));
  return matched.length > 0 && matched.every((term) => isPlaceTerm(term, plan));
}

/** Whether a term is a place's name and nothing more ("Kanchipuram", not "Kutch embroidery"). */
function isPlaceTerm(term: string, plan: ResearchPlan): boolean {
  const key = normalizeText(term);
  return key !== "" && (normalizeText(plan.place ?? "") === key || KNOWN_PLACES.some((place) => normalizeText(place.name) === key));
}

/** Words that put a paper or book on a textile topic ("pattern" and "print" are too common in other fields). */
const TOPIC_WORDS: readonly string[] = [
  "textile", "textiles", "fabric", "fabrics", "cloth", "garment", "garments", "clothing", "costume", "fashion", "sewing",
  "weaving", "weavers", "woven", "loom", "looms", "handloom", "embroidery", "embroidered", "dyeing", "dyed", "sari", "saree",
  "sarees", "shawl", "yarn", "silk", "cotton", "wool", "apparel", "tailoring", "craft", "crafts",
];

/** Whether a card carries a topic word beyond the place: the plan's other terms, or a textile word. */
export function hasTopic(draft: ResourceDraft, plan: ResearchPlan): boolean {
  const text = haystack(draft);
  const others = [...plan.mustTerms, ...plan.expandTerms].filter((term) => !isPlaceTerm(term, plan));
  return [...others, ...TOPIC_WORDS].some((word) => hasPhrase(text, word));
}

/** Whether an object or picture is dated well outside the period the question asks about (5 years either side). */
export function outOfPeriod(draft: ResourceDraft, plan: ResearchPlan): boolean {
  if (plan.dateFrom === null || plan.dateTo === null || !draft.dateRange) return false;
  if (draft.kind !== "object" && draft.kind !== "image") return false;
  const from = draft.dateRange.from ?? draft.dateRange.to;
  const to = draft.dateRange.to ?? draft.dateRange.from;
  if (from === null || to === null) return false;
  return to < plan.dateFrom - 5 || from > plan.dateTo + 5;
}

/**
 * The cards worth showing: on topic (a must-term, unless the source's own search is precise
 * and trusted, as the V&A's is), not a shop page, not noise, not from another period, and for
 * community pictures and web pages on a general topic, about textiles or clothing. Curated rows
 * and link-outs are chosen by code already and always pass.
 */
export function relevant(drafts: readonly ResourceDraft[], plan: ResearchPlan, options: { trusted?: ReadonlySet<string>; question?: string } = {}): ResourceDraft[] {
  return drafts.filter((draft) => {
    if (!options.trusted?.has(draft.ref) && !hasMustTerm(draft, plan)) return false;
    if (isNoise(draft, plan)) return false;
    if (outOfPeriod(draft, plan)) return false;
    if (draft.source === "web" && (isShop(draft.pageUrl, `${draft.title} ${draft.snippet ?? ""}`) || isCopySite(draft.pageUrl) || isSocial(draft.pageUrl))) return false;
    if ((draft.tier === "scholarly" || draft.tier === "book") && placeOnly(draft, plan) && !hasTopic(draft, plan)) return false;
    if ((draft.tier === "community" || draft.tier === "web") && !hasContext(draft, plan, options.question ?? "")) return false;
    return true;
  });
}

/** Journals and hosts the scholarly report found low-signal on Indian craft queries: ranked down, never labelled. */
const LOW_SIGNAL_VENUES = /\b(granthaalayah|shodhkosh|ijisrt|ijfmr|ijarsct|ijsshmr|ijcrt|ijnrd|zenodo|international journal of (scientific|innovative|advanced) research|international research journal)\b/i;

export function isLowSignalVenue(venue: string | null | undefined): boolean {
  return Boolean(venue && LOW_SIGNAL_VENUES.test(venue));
}

/** Hosts whose pages are never read for passages (link cards only): terms ban it, or spam was found. */
export const DO_NOT_READ_HOSTS: readonly string[] = ["sahapedia.org", "globalinch.org", "dsource.in", "are.na", "pinterest.com", "instagram.com", "facebook.com"];

export function mayRead(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return !DO_NOT_READ_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
  } catch {
    return false;
  }
}
