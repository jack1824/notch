import { describe, expect, it } from "vitest";
import { studentOf, swatchbookView } from "@/lib/data/studio";
import { addItem, editContext } from "@/lib/store/edits";
import { buildSeed } from "@/lib/store/seed";
import { paletteFromHexes } from "@/lib/palette";
import { tableCardSize, type ColorCluster } from "@/lib/swatchbook";
import { itemUsage } from "@/lib/store/edits-delete";
import {
  autoTags,
  cardCaption,
  clusterForHex,
  deletionLines,
  detailSource,
  detailTitle,
  isSomeday,
  itemLabel,
  keepChosenColors,
  matchesQuery,
  parseView,
  SOMEDAY_TAG,
  tableSize,
  toBookItem,
  type BookItem,
  VIEW_COOKIE,
  viewCookie,
} from "./model";

// The Swatchbook screen's pure rules, run on the seed (and on items added to it the way the
// capture sheet saves them), so nothing here reads or writes the store on disk.

const t = buildSeed();
const aditi = studentOf(t, "aditirao");
const ctx = editContext();

const picture = addItem(
  t,
  aditi,
  {
    kind: "image",
    title: "Test laterite wall",
    alt_text: "A wet laterite wall, rust and ochre, after rain",
    source: "upload",
    palette: paletteFromHexes(["#8E4A2A", "#B7793F"]),
    tags: [SOMEDAY_TAG],
  },
  ctx,
);
const link = addItem(
  t,
  aditi,
  { kind: "link", url: "https://www.pinterest.com/pin/755056693773113320/", source: "pinterest", source_label: "a pinner" },
  ctx,
);
const note = addItem(t, aditi, { kind: "note", note: "Test note, madder fades", source: "upload" }, ctx);

const view = swatchbookView(t, aditi);
const items = view.items.map(toBookItem);
const byId = (id: string): BookItem => items.find((item) => item.id === id) as BookItem;

describe("detailTitle and detailSource", () => {
  it("names a picture by its title, a link by its caption, and a note as a note", () => {
    expect(detailTitle(byId(picture.id))).toBe("Test laterite wall");
    expect(detailTitle(byId(link.id))).toBe("Pinterest, a pinner");
    expect(detailTitle(byId(note.id))).toBe("Note");
  });

  it("says where it came from, or the day a note was written", () => {
    expect(detailSource(byId(link.id))).toBe("Saved from Pinterest, a pinner");
    expect(detailSource({ kind: "note", savedFrom: "", created_at: "2026-10-02T20:00:00.000Z" })).toBe(
      "Written on Oct 3",
    );
  });
});

describe("matchesQuery", () => {
  it("finds a picture by its description, a palette name or a tag, in any case", () => {
    expect(matchesQuery(byId(picture.id), "OCHRE after")).toBe(true);
    expect(matchesQuery(byId(picture.id), "rust")).toBe(true);
    expect(matchesQuery(byId(picture.id), "someday")).toBe(true);
    expect(matchesQuery(byId(picture.id), "rust indigo")).toBe(false);
  });

  it("finds a link by its site, and a note by its text", () => {
    expect(byId(link.id).site).toBe("pinterest.com");
    expect(matchesQuery(byId(link.id), "pinterest.com")).toBe(true);
    expect(matchesQuery(byId(note.id), "madder")).toBe(true);
  });

  it("lets everything through an empty query", () => {
    expect(items.every((item) => matchesQuery(item, "  "))).toBe(true);
  });
});

describe("autoTags", () => {
  it("leaves out the palette's names and Someday", () => {
    const item = byId(picture.id);
    expect(item.tags.slice(0, 2)).toEqual(item.palette.map((color) => color.name));
    expect(autoTags(item)).toEqual([]);
    expect(autoTags({ tags: ["Texture", "Rust", SOMEDAY_TAG], palette: item.palette })).toEqual(["Texture"]);
  });
});

describe("clusterForHex", () => {
  it("takes the cluster holding the color, written with or without #, else the nearest", () => {
    const first = view.clusters[0];
    expect(clusterForHex(view.clusters, first.members[0].slice(1))?.id).toBe(first.id);
    expect(clusterForHex(view.clusters, first.members[0])?.id).toBe(first.id);
    expect(clusterForHex(view.clusters, "8E3329")).not.toBeNull();
  });

  it("ignores anything that is not a color", () => {
    expect(clusterForHex(view.clusters, "red")).toBeNull();
    expect(clusterForHex(view.clusters, undefined)).toBeNull();
    expect(clusterForHex([], "8E3328")).toBeNull();
  });
});

describe("keepChosenColors", () => {
  const cluster = (name: string, hex: string, names: string[] = [name]): ColorCluster => ({
    id: hex,
    name,
    hex,
    members: [hex],
    names,
    weight: names.length,
  });
  const onionPink = cluster("Onion pink", "#C49A98");
  const indigo = cluster("Indigo", "#2E3A87");

  it("follows a chosen color to its refreshed group, with the group's new members", () => {
    const refreshed = { ...onionPink, members: ["#C49A98", "#C79C9A"], weight: 4 };
    expect(keepChosenColors([onionPink], [indigo, refreshed])).toEqual([refreshed]);
  });

  it("follows a group that another name now leads, so the row holds one dot for it", () => {
    const gulabi = cluster("Gulabi", "#E39AAE", ["Gulabi", "Onion pink"]);
    expect(keepChosenColors([onionPink, indigo], [gulabi, indigo])).toEqual([gulabi, indigo]);
  });

  it("falls back to the group sharing most names, and keeps a color the data no longer has", () => {
    const pinks = cluster("Gulabi", "#E39AAE", ["Gulabi", "Onion pink"]);
    const roses = cluster("Rose", "#D98C9C", ["Rose", "Gulabi", "Onion pink"]);
    expect(keepChosenColors([pinks], [roses, indigo])).toEqual([roses]);
    const oxblood = cluster("Oxblood", "#5A1E24");
    expect(keepChosenColors([oxblood], [indigo])).toEqual([oxblood]);
  });

  it("counts a group reached twice once", () => {
    const gulabi = cluster("Gulabi", "#E39AAE", ["Gulabi", "Onion pink"]);
    const chosenGulabi = cluster("Gulabi", "#E39AAE");
    expect(keepChosenColors([onionPink, chosenGulabi], [gulabi])).toEqual([gulabi]);
  });
});

describe("tableSize", () => {
  it("sizes a dropped card as the saved item will be, guessing a portrait photo when the size is unknown", () => {
    expect(tableSize(1200, 1500)).toEqual(tableCardSize(1200, 1500));
    expect(tableSize(undefined, undefined)).toEqual(tableCardSize(1600, 2000));
  });

  it("widens a small picture's card to fit its caption, keeping its shape up to the tallest card", () => {
    expect(tableSize(192, 192)).toEqual({ tableWidth: 120, tableHeight: 120 });
    expect(tableSize(512, 256)).toEqual({ tableWidth: 120, tableHeight: 61 });
    expect(tableSize(100, 3000)).toEqual({ tableWidth: 120, tableHeight: 340 });
  });

  it("gives a saved small picture the size its dropped card had, and leaves the seed's cards as drawn", () => {
    const small = addItem(t, aditi, { kind: "image", title: "Test icon", source: "upload", width: 192, height: 192 }, ctx);
    const saved = swatchbookView(t, aditi).items.map(toBookItem).find((item) => item.id === small.id);
    expect(saved).toMatchObject(tableSize(192, 192));
    const seed = swatchbookView(buildSeed(), aditi);
    for (const item of seed.items.filter((candidate) => candidate.kind !== "note")) {
      expect(toBookItem(item)).toMatchObject({ tableWidth: item.tableWidth, tableHeight: item.tableHeight });
    }
  });
});

describe("names and captions (never a bare Upload)", () => {
  const unnamed = addItem(t, aditi, { kind: "image", source: "upload", palette: [], tags: [] }, ctx);
  const named = addItem(t, aditi, { kind: "image", source: "upload", source_label: "khadi swatch 02", palette: [], tags: [] }, ctx);
  const fresh = swatchbookView(t, aditi).items.map(toBookItem);
  const find = (id: string) => fresh.find((item) => item.id === id) as BookItem;

  it("names an unnamed upload by its day and captions it Uploaded", () => {
    const item = find(unnamed.id);
    expect(itemLabel(item)).toMatch(/^Picture, [A-Z][a-z]{2} \d{1,2}$/);
    expect(detailTitle(item)).toBe(itemLabel(item));
    expect(cardCaption(item)).toBe("Uploaded");
  });

  it("names an upload by its file name", () => {
    expect(itemLabel(find(named.id))).toBe("khadi swatch 02");
    expect(cardCaption(find(named.id))).toBe("khadi swatch 02");
  });

  it("keeps a title first and other captions as they are", () => {
    expect(itemLabel(byId(picture.id))).toBe("Test laterite wall");
    expect(cardCaption(byId(link.id))).toBe("Pinterest, a pinner");
  });

  it("tells Someday by the tag", () => {
    expect(isSomeday(byId(picture.id))).toBe(true);
    expect(isSomeday(byId(link.id))).toBe(false);
  });
});

describe("deletionLines", () => {
  it("says only what applies and always ends with the warning", () => {
    expect(deletionLines(itemUsage(t, aditi, note.id))).toEqual(["This cannot be undone."]);
  });

  it("names the projects and stages, what is deleted with it, and what it comes out of", () => {
    const lines = deletionLines({
      kind: "image",
      projects: [
        { projectId: "p1", title: "Rain", places: ["Mood", "Final looks", "references"], published: true, cover: true, nextCoverLabel: "look 2" },
        { projectId: "p2", title: "Kolam", places: ["references"], published: false, cover: true, nextCoverLabel: null },
      ],
      techPackFlats: [{ projectTitle: "Rain", side: "front" }],
      deletes: { repeats: 2, colorways: 1 },
      photoIn: { samples: 1, fittings: 0, craftDocs: 2, rangeCells: 3, materials: 0 },
      printExports: 1,
    });
    expect(lines).toEqual([
      "It is in Rain: Mood, Final looks and references.",
      "It is in Kolam: references.",
      "It is the cover of Rain's portfolio page. Look 2 takes its place.",
      "Kolam's portfolio page will have no cover picture until you add a final look.",
      "Rain's tech pack shows the drawn flat instead of it.",
      "Also deleted: 2 repeats made from it in the Repeat Maker and 1 colorway in Colorway Studio.",
      "It comes out of 1 sample, 2 craft studies and the range plan.",
      "Print exports made from it keep their files.",
      "This cannot be undone.",
    ]);
  });

  it("lists four projects, then counts the rest", () => {
    const project = (n: number) => ({ projectId: `p${n}`, title: `P${n}`, places: ["references"], published: false, cover: false, nextCoverLabel: null });
    const lines = deletionLines({
      kind: "image",
      projects: [1, 2, 3, 4, 5, 6].map(project),
      techPackFlats: [],
      deletes: { repeats: 0, colorways: 0 },
      photoIn: { samples: 0, fittings: 0, craftDocs: 0, rangeCells: 0, materials: 0 },
      printExports: 0,
    });
    expect(lines.slice(4)).toEqual(["And 2 more projects.", "This cannot be undone."]);
  });
});

describe("the remembered view", () => {
  it("takes only the two views, from the address or the cookie", () => {
    expect(parseView("grid")).toBe("grid");
    expect(parseView("table")).toBe("table");
    expect(parseView("Grid")).toBeUndefined();
    expect(parseView("")).toBeUndefined();
    expect(parseView(null)).toBeUndefined();
    expect(parseView(undefined)).toBeUndefined();
  });

  it("writes a cookie the page reads back", () => {
    const cookie = viewCookie("grid");
    const [pair, ...attributes] = cookie.split("; ");
    expect(pair).toBe(`${VIEW_COOKIE}=grid`);
    expect(parseView(pair.split("=")[1])).toBe("grid");
    expect(attributes).toContain("Path=/studio");
    expect(attributes).toContain("SameSite=Lax");
    expect(attributes.some((part) => /^Max-Age=\d+$/.test(part))).toBe(true);
  });
});
