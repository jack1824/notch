import { describe, expect, it } from "vitest";
import { landingSource, SOURCE_LABELS, SOURCE_ORDER, sourceFromRef, sourceFromReferrer, taggedLink } from "./sources";

describe("sourceFromRef", () => {
  it("reads the tags and their short forms, any case and spacing", () => {
    expect(sourceFromRef(" IG ")).toBe("instagram");
    expect(sourceFromRef("instagram")).toBe("instagram");
    expect(sourceFromRef("li")).toBe("linkedin");
    expect(sourceFromRef("QR")).toBe("qr");
    expect(sourceFromRef("other")).toBe("other");
    expect(sourceFromRef("search")).toBe("search");
  });

  it("gives null for none or an unknown tag, so the referrer decides", () => {
    expect(sourceFromRef(null)).toBeNull();
    expect(sourceFromRef("")).toBeNull();
    expect(sourceFromRef("newsletter")).toBeNull();
    expect(landingSource("newsletter", "https://www.linkedin.com/feed/", "notch.app")).toBe("linkedin");
    expect(landingSource("qr", "https://www.linkedin.com/feed/", "notch.app")).toBe("qr");
  });
});

describe("sourceFromReferrer", () => {
  it("knows Instagram and LinkedIn, and calls every other site other", () => {
    expect(sourceFromReferrer("https://l.instagram.com/?u=x", "notch.app")).toBe("instagram");
    expect(sourceFromReferrer("https://www.instagram.com/aditi/", "notch.app")).toBe("instagram");
    expect(sourceFromReferrer("https://lnkd.in/abc", "notch.app")).toBe("linkedin");
    expect(sourceFromReferrer("https://www.linkedin.com/in/x", "notch.app")).toBe("linkedin");
    expect(sourceFromReferrer("https://www.google.com/", "notch.app")).toBe("other");
    expect(sourceFromReferrer("https://notinstagram.com/", "notch.app")).toBe("other");
  });

  it("is null on the portfolio's own host and direct without one or with a malformed one", () => {
    expect(sourceFromReferrer("http://localhost:3000/aditirao", "localhost:3000")).toBeNull();
    expect(sourceFromReferrer("", "notch.app")).toBe("direct");
    expect(sourceFromReferrer(null, "notch.app")).toBe("direct");
    expect(sourceFromReferrer("not a url", "notch.app")).toBe("direct");
  });
});

describe("taggedLink and the labels", () => {
  it("builds the shared links", () => {
    expect(taggedLink("http://localhost:3000/", "/aditirao", "qr")).toBe("http://localhost:3000/aditirao?ref=qr");
    expect(taggedLink("https://notch.app", "/kabirmenon", null)).toBe("https://notch.app/kabirmenon");
  });

  it("names every source, Other sites included, QR cards shortened", () => {
    expect(SOURCE_ORDER).toHaveLength(Object.keys(SOURCE_LABELS).length);
    expect(SOURCE_LABELS.other).toBe("Other sites");
    expect(SOURCE_LABELS.qr).toBe("QR cards");
  });
});
