import { describe, expect, it } from "vitest";
import { apaCitation, authorList, cleanMakers, harvardCitation, httpsUrl, imageAttribution, makerLine, MAKER_NOT_RECORDED, plain } from "./credit";

describe("makers", () => {
  it("are kept exactly as recorded, and never guessed", () => {
    expect(cleanMakers([{ name: "Unknown" }, { name: "anonymous" }, { name: "" }])).toEqual([]);
    expect(makerLine([])).toBe(MAKER_NOT_RECORDED);
    expect(makerLine(cleanMakers([{ name: "Test Printer", role: "Made" }]))).toBe("Test Printer, made");
  });

  it("drop markup from record fields", () => {
    expect(plain('<a href="x">Test Photographer</a> &amp; co')).toBe("Test Photographer & co");
    expect(imageAttribution(null, "CC BY 2.0", "Openverse")).toBe("Author not recorded, CC BY 2.0, via Openverse");
  });
});

describe("citations", () => {
  const meta = {
    type: "article" as const,
    authors: [
      { given: "Dr Test", family: "Author" },
      { given: "Second Name", family: "Writer" },
    ],
    year: 2016,
    title: "A test title",
    container: "Test Journal",
    volume: "4",
    issue: "1",
    pages: "1-9",
    publisher: null,
    doi: "10.9999/x",
    url: null,
  };

  it("are APA 7 and Harvard, plain text, from the metadata", () => {
    expect(apaCitation(meta)).toBe("Author, T., & Writer, S. N. (2016). A test title. Test Journal, 4(1), 1-9. https://doi.org/10.9999/x");
    expect(harvardCitation(meta)).toBe("Author, T. and Writer, S.N. (2016) 'A test title', Test Journal, 4(1), pp. 1-9. doi:10.9999/x.");
    expect(apaCitation({ ...meta, type: "book", authors: [], year: null, doi: null, publisher: "Test Press" })).toBe("A test title. (n.d.). Test Press.");
  });

  it("list at most three authors on a card", () => {
    expect(authorList([1, 2, 3, 4].map((n) => ({ given: "A", family: `F${n}` })))).toEqual(["A F1", "A F2", "A F3", "et al."]);
  });
});

describe("addresses", () => {
  it("become https without tracking", () => {
    expect(httpsUrl("//thumb.wikimedia.org/x.jpg?utm_source=y")).toBe("https://thumb.wikimedia.org/x.jpg");
    expect(httpsUrl("javascript:alert(1)")).toBeNull();
    expect(httpsUrl("https://user:pass@example.org/")).toBeNull();
  });
});
