import { describe, expect, it } from "vitest";
import { IMAGE_TOO_LARGE, IMAGE_TYPE_REFUSED, linkInText, SAVE_FAILED, trimLink } from "./saving";
import { firstLink, readShare, readShareQuery, shareErrorFor, shareLocation, SHARE_ERROR_TEXT } from "./share";

const fields = (values: Partial<{ title: string; text: string; url: string }>) => ({
  title: values.title ?? null,
  text: values.text ?? null,
  url: values.url ?? null,
});

describe("firstLink", () => {
  it("finds the first web address and leaves sentence punctuation off", () => {
    expect(firstLink("See https://pin.it/AbC123.")).toBe("https://pin.it/AbC123");
    expect(firstLink("(https://www.vogue.com/fashion-shows)")).toBe("https://www.vogue.com/fashion-shows");
    expect(firstLink(null, "no link here", "then https://example.com/a?b=1!")).toBe("https://example.com/a?b=1");
    expect(firstLink("Look https://example.com/page, so good")).toBe("https://example.com/page");
  });

  it("keeps a closing bracket the address opened (Wikipedia)", () => {
    expect(firstLink("https://en.wikipedia.org/wiki/Ajrakh_(textile)")).toBe("https://en.wikipedia.org/wiki/Ajrakh_(textile)");
    expect(firstLink("(see https://en.wikipedia.org/wiki/Ajrakh_(textile)).")).toBe("https://en.wikipedia.org/wiki/Ajrakh_(textile)");
    expect(readShare(fields({ text: "https://en.wikipedia.org/wiki/Bandhani_(tie-dye)" }), false).link).toBe(
      "https://en.wikipedia.org/wiki/Bandhani_(tie-dye)",
    );
  });

  it("refuses what is not a web address", () => {
    expect(firstLink("javascript:alert(1)")).toBeNull();
    expect(firstLink("ftp://example.com/a")).toBeNull();
    expect(firstLink("https://localhost/")).toBeNull();
    expect(firstLink("")).toBeNull();
    expect(firstLink(`https://example.com/${"a".repeat(2100)}`)).toBeNull();
  });
});

describe("readShare", () => {
  it("Pinterest: the pin.it link from the text, without the app's words", () => {
    expect(readShare(fields({ text: "Check out this Pin! https://pin.it/AbC123" }), false)).toEqual({
      link: "https://pin.it/AbC123",
      title: null,
      note: null,
      source: "pinterest",
    });
  });

  it("Instagram: a post link with its share tracking is an Instagram link", () => {
    const share = readShare(fields({ text: "https://www.instagram.com/p/DbsBULrBWFx/?igsh=MWQ1ZGUxMzBjMQ==" }), false);
    expect(share).toMatchObject({ source: "instagram", note: null });
    expect(share.link).toContain("instagram.com/p/DbsBULrBWFx/");
  });

  it("Chrome: the page title and the address in the text", () => {
    expect(readShare(fields({ title: "Ajrak - Wikipedia", text: "https://en.wikipedia.org/wiki/Ajrak" }), false)).toEqual({
      link: "https://en.wikipedia.org/wiki/Ajrak",
      title: "Ajrak - Wikipedia",
      note: null,
      source: "web",
    });
  });

  it("a desktop share's url field, and words around a link kept as the note", () => {
    expect(readShare(fields({ url: "https://www.vogue.com/a", text: "Look at the collar here" }), false)).toMatchObject({
      link: "https://www.vogue.com/a",
      note: "Look at the collar here",
      source: "web",
    });
    expect(readShare(fields({ text: "Indigo for the jacket https://pin.it/x1 and the trims" }), false).note).toBe(
      "Indigo for the jacket and the trims",
    );
  });

  it("a title that is only the link is no title", () => {
    expect(readShare(fields({ title: "https://pin.it/x1", text: "https://pin.it/x1" }), false).title).toBeNull();
  });

  it("text with no link is a note; pictures with no link come from the share sheet", () => {
    expect(readShare(fields({ text: "Madder fades after three washes" }), false)).toEqual({
      link: null,
      title: null,
      note: "Madder fades after three washes",
      source: "share_sheet",
    });
    expect(readShare(fields({ title: "Dye notes" }), false).note).toBe("Dye notes");
    expect(readShare(fields({}), true)).toEqual({ link: null, title: null, note: null, source: "share_sheet" });
    expect(readShare(fields({ text: "javascript:alert(1)" }), false)).toMatchObject({ link: null, note: "javascript:alert(1)" });
  });

  it("everything empty is nothing", () => {
    expect(readShare(fields({ title: "  ", text: "" }), false)).toEqual({ link: null, title: null, note: null, source: "share_sheet" });
  });
});

describe("the share page's address", () => {
  const none = { capped: 0, notice: null } as const;

  it("lists the saved items and the refused count, or the reason nothing was saved", () => {
    expect(shareLocation({ items: ["a-1", "b-2"], refused: 1, ...none, error: null })).toBe("/share-target?item=a-1&item=b-2&refused=1");
    expect(shareLocation({ items: [], refused: 2, ...none, error: "type" })).toBe("/share-target?error=type");
    expect(shareLocation({ items: ["bad id!"], refused: 0, ...none, error: null })).toBe("/share-target?error=nothing");
  });

  it("says how many went past the limit and why a link came without its picture", () => {
    expect(shareLocation({ items: ["a-1"], refused: 3, capped: 2, notice: null, error: null })).toBe(
      "/share-target?item=a-1&refused=3&capped=2",
    );
    expect(shareLocation({ items: ["a-1"], refused: 0, capped: 0, notice: "no_image", error: null })).toBe(
      "/share-target?item=a-1&notice=no_image",
    );
    // Never more capped than refused; nothing beside an outcome with no items.
    expect(shareLocation({ items: ["a-1"], refused: 1, capped: 5, notice: null, error: null })).toBe("/share-target?item=a-1&refused=1&capped=1");
    expect(shareLocation({ items: [], refused: 2, capped: 2, notice: "no_image", error: "type" })).toBe("/share-target?error=type");
  });

  it("reads it back, dropping what is malformed", () => {
    expect(readShareQuery({ item: ["a-1", "a-1", "<b>"], refused: "2" })).toEqual({ items: ["a-1"], refused: 2, ...none, error: null });
    expect(readShareQuery({ item: "a-1", refused: "-4", error: "nope" })).toEqual({ items: ["a-1"], refused: 0, ...none, error: null });
    expect(readShareQuery({ error: "size" })).toEqual({ items: [], refused: 0, ...none, error: "size" });
    expect(readShareQuery({ item: "a-1", refused: "3", capped: "9", notice: "no_image" })).toEqual({
      items: ["a-1"],
      refused: 3,
      capped: 3,
      notice: "no_image",
      error: null,
    });
    expect(readShareQuery({ item: "a-1", notice: "<script>" }).notice).toBeNull();
    expect(readShareQuery({ notice: "no_image", error: "size" }).notice).toBeNull();
  });

  it("round-trips an outcome", () => {
    const outcome = { items: ["a-1", "b-2"], refused: 4, capped: 3, notice: "refused" as const, error: null };
    const query = Object.fromEntries(
      [...new URLSearchParams(shareLocation(outcome).split("?")[1]).keys()].map((key) => {
        const values = new URLSearchParams(shareLocation(outcome).split("?")[1]).getAll(key);
        return [key, values.length > 1 ? values : values[0]];
      }),
    );
    expect(readShareQuery(query)).toEqual(outcome);
  });

  it("names the reason a picture was refused", () => {
    expect(shareErrorFor(IMAGE_TYPE_REFUSED)).toBe("type");
    expect(shareErrorFor(IMAGE_TOO_LARGE)).toBe("size");
    expect(shareErrorFor(SAVE_FAILED)).toBe("failed");
    for (const text of Object.values(SHARE_ERROR_TEXT)) expect(text).not.toMatch(/[—–]/);
  });
});

describe("linkInText and trimLink (one rule for pasted and shared links)", () => {
  it("drops the sentence's punctuation and unopened brackets, keeps the address's own", () => {
    expect(trimLink("https://example.com/page,")).toBe("https://example.com/page");
    expect(trimLink("https://example.com/a?b=1!).")).toBe("https://example.com/a?b=1");
    expect(trimLink("https://en.wikipedia.org/wiki/Ajrakh_(textile)")).toBe("https://en.wikipedia.org/wiki/Ajrakh_(textile)");
    expect(trimLink("https://example.com/a[1]")).toBe("https://example.com/a[1]");
    expect(trimLink("https://example.com/a]")).toBe("https://example.com/a");
    expect(trimLink("...")).toBe("");
  });

  it("finds the first http(s) address only", () => {
    expect(linkInText("Look at this https://pin.it/AbC123!")).toBe("https://pin.it/AbC123");
    expect(linkInText("«https://example.com/a»")).toBe("https://example.com/a");
    expect(linkInText("www.vogue.com")).toBeNull();
    expect(linkInText("")).toBeNull();
  });
});
