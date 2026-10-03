import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ID } from "@/lib/mock";
import { IMAGE_TYPE_REFUSED, LINK_PROBLEM_TEXT, MAX_TEXT } from "@/lib/saving";

// The M5 actions' input checks: these are public endpoints, so whatever a page (or anyone)
// sends is checked before it reaches the store. Run on a store in a temporary folder, as the
// default student (no request, so no persona cookie), with the network replaced.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/link-preview", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/link-preview")>()),
  previewLink: vi.fn(),
}));

const INVALID = { ok: false, error: "Something in that change was not valid." };

let dir: string;
let actions: typeof import("./actions");
let db: typeof import("@/lib/store/db");
let preview: typeof import("@/lib/link-preview");

/** A PNG's first bytes: enough for the type and size checks. */
function png(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

function form(fields: Record<string, string | string[]>, file: File | null = new File([png(900, 1200)], "a.png", { type: "image/png" })) {
  const data = new FormData();
  if (file) data.set("file", file);
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) data.append(name, one);
  return data;
}

const itemOf = async (id: string) => (await db.readTables()).items.find((item) => item.id === id);

/** A link saved without its picture, ready for "Add the picture". */
async function linkWithoutPicture(title: string) {
  vi.mocked(preview.previewLink).mockResolvedValueOnce({
    pageUrl: "https://www.etsy.com/listing/9",
    source: "web",
    sourceLabel: "etsy.com",
    title: null,
    imageAlt: null,
    image: null,
    problem: "refused",
  });
  const saved = await actions.saveLink({ url: "https://www.etsy.com/listing/9", note: title });
  if (!saved.ok) throw new Error(saved.error);
  return saved.value.item.id;
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-actions-"));
  // db.ts reads NOTCH_DATA_DIR when it loads, so the modules load after it is set.
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  preview = await import("@/lib/link-preview");
  actions = await import("./actions");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

// A block body: a function returned from beforeEach would run as the test's cleanup.
beforeEach(() => {
  vi.mocked(preview.previewLink).mockReset();
});

describe("uploadImage", () => {
  it("names the hexes the browser read and puts the names first in the tags", async () => {
    const result = await actions.uploadImage(form({ palette: ["#943128", "#2e3883"], tags: "Someday", width: "900", height: "1200", note: "Test upload" }));
    if (!result.ok) throw new Error(result.error);
    expect(result.value.palette).toEqual([
      { name: "Madder red", hex: "#943128" },
      { name: "Indigo", hex: "#2E3883" },
    ]);
    expect((await itemOf(result.value.id))?.tags).toEqual(["Madder red", "Indigo", "Someday"]);
  });

  it("refuses names, malformed hexes and too many colors, and checks the bytes", async () => {
    expect(await actions.uploadImage(form({ palette: "Indigo" }))).toEqual(INVALID);
    expect(await actions.uploadImage(form({ palette: "#2E3A8" }))).toEqual(INVALID);
    expect(await actions.uploadImage(form({ palette: Array(11).fill("#2E3A87") }))).toEqual(INVALID);
    expect(await actions.uploadImage(form({ width: "-4", height: "10" }))).toEqual(INVALID);
    expect(await actions.uploadImage(form({ source: "pinterest" }))).toEqual(INVALID);
    // Says it is a PNG; it is not.
    expect(await actions.uploadImage(form({}, new File(["<svg/>"], "a.png", { type: "image/png" })))).toEqual({
      ok: false,
      error: IMAGE_TYPE_REFUSED,
    });
    expect(await actions.uploadImage(form({}, null))).toEqual({ ok: false, error: "Choose an image to save." });
  });
});

describe("saveLink", () => {
  it("refuses what is not text, empty text or text past the limit, saving nothing", async () => {
    const count = (await db.readTables()).items.length;
    for (const url of [42, "", "   ", `https://example.com/${"a".repeat(MAX_TEXT.link)}`]) {
      expect(await actions.saveLink({ url } as never)).toEqual(INVALID);
    }
    expect(await actions.saveLink({ url: "https://example.com/", tags: Array(11).fill("Test") })).toEqual(INVALID);
    expect(await actions.saveLink({ url: "https://example.com/", x: Number.NaN, y: 1 })).toEqual(INVALID);
    expect(vi.mocked(preview.previewLink)).not.toHaveBeenCalled();
    expect((await db.readTables()).items).toHaveLength(count);
  });

  it("hands the raw text to the preview and answers with the notice", async () => {
    const id = await linkWithoutPicture("Test saved link");
    expect(vi.mocked(preview.previewLink)).toHaveBeenCalledWith("https://www.etsy.com/listing/9");
    expect(await itemOf(id)).toMatchObject({ kind: "link", note: "Test saved link", source_label: "etsy.com" });
  });

  it("answers a refused address with its sentence", async () => {
    vi.mocked(preview.previewLink).mockRejectedValueOnce(new preview.LinkError("blocked_address"));
    expect(await actions.saveLink({ url: "http://10.0.0.1/" })).toEqual({ ok: false, error: LINK_PROBLEM_TEXT.blocked_address });
  });
});

describe("attachImage", () => {
  it("refuses a bad id, a missing file, a name for a color", async () => {
    const id = await linkWithoutPicture("Test attach checks");
    expect(await actions.attachImage("", form({}))).toEqual(INVALID);
    expect(await actions.attachImage("x".repeat(65), form({}))).toEqual(INVALID);
    expect(await actions.attachImage(id, form({}, null))).toEqual({ ok: false, error: "Choose an image to save." });
    expect(await actions.attachImage(id, form({ palette: "Indigo" }))).toEqual(INVALID);
    expect(await actions.attachImage(id, form({}, new File(["hello"], "a.txt", { type: "text/plain" })))).toEqual({
      ok: false,
      error: IMAGE_TYPE_REFUSED,
    });
    expect((await itemOf(id))?.kind).toBe("link");
  });

  it("turns the link into a picture with the browser's size and colors", async () => {
    const id = await linkWithoutPicture("Test attach");
    const result = await actions.attachImage(id, form({ width: "800", height: "1000", palette: "#2E3A87" }));
    expect(result).toMatchObject({ ok: true, value: { id, kind: "image", width: 800, height: 1000, palette: [{ name: "Indigo", hex: "#2E3A87" }] } });
  });
});

describe("editItemDetails", () => {
  it("refuses text past each limit and anything but text or null", async () => {
    const wall = ID.item.lateriteWall;
    expect(await actions.editItemDetails(wall, { alt_text: "a".repeat(MAX_TEXT.alt + 1) })).toEqual(INVALID);
    expect(await actions.editItemDetails(wall, { title: "a".repeat(MAX_TEXT.title + 1) })).toEqual(INVALID);
    expect(await actions.editItemDetails(wall, { note: "a".repeat(MAX_TEXT.note + 1) })).toEqual(INVALID);
    expect(await actions.editItemDetails(wall, { title: 3 } as never)).toEqual(INVALID);
    expect(await actions.editItemDetails("", { title: "Test" })).toEqual(INVALID);
    expect((await itemOf(wall))?.title).toBe("Laterite wall after rain");
  });

  it("saves the limits exactly, leaves out what is not sent, and refuses others' items in words", async () => {
    const wall = ID.item.lateriteWall;
    const alt = "a".repeat(MAX_TEXT.alt);
    expect(await actions.editItemDetails(wall, { alt_text: alt })).toEqual({
      ok: true,
      value: { title: "Laterite wall after rain", alt_text: alt, note: (await itemOf(wall))?.note ?? null },
    });
    expect(await actions.editItemDetails(wall, { alt_text: null })).toMatchObject({ ok: true, value: { alt_text: null } });
    expect(await actions.editItemDetails(ID.item.workwearBoard, { title: "Mine" })).toEqual({
      ok: false,
      error: "That item is not in your Swatchbook.",
    });
  });
});

describe("saveItemPalettes", () => {
  it("refuses an empty or oversized batch, names, and malformed hexes", async () => {
    const entry = { itemId: ID.item.lateriteWall, hexes: ["#2E3A87"] };
    expect(await actions.saveItemPalettes([])).toEqual(INVALID);
    expect(await actions.saveItemPalettes(Array(9).fill(entry))).toEqual(INVALID);
    expect(await actions.saveItemPalettes([{ ...entry, hexes: [] }])).toEqual(INVALID);
    expect(await actions.saveItemPalettes([{ ...entry, hexes: Array(11).fill("#2E3A87") }])).toEqual(INVALID);
    expect(await actions.saveItemPalettes([{ ...entry, hexes: ["Indigo"] }])).toEqual(INVALID);
    expect(await actions.saveItemPalettes([{ ...entry, hexes: ["2E3A87"] }])).toEqual(INVALID);
    expect(await actions.saveItemPalettes([{ ...entry, width: 0 }])).toEqual(INVALID);
  });

  it("fills in only empty palettes of the student's own pictures, named on the server", async () => {
    const saved = await actions.uploadImage(form({}));
    if (!saved.ok) throw new Error(saved.error);
    expect(saved.value.palette).toEqual([]);
    const result = await actions.saveItemPalettes([
      { itemId: saved.value.id, hexes: ["#943128", "#2E3883"], width: 3024, height: 4032 },
      // Has a palette already; another student's; unknown: skipped, not refused.
      { itemId: ID.item.lateriteWall, hexes: ["#2E3A87"] },
      { itemId: ID.item.workwearBoard, hexes: ["#2E3A87"] },
      { itemId: "nope", hexes: ["#2E3A87"] },
    ]);
    const palette = [
      { name: "Madder red", hex: "#943128" },
      { name: "Indigo", hex: "#2E3883" },
    ];
    expect(result).toEqual({ ok: true, value: { saved: [{ id: saved.value.id, palette }] } });
    expect(await itemOf(saved.value.id)).toMatchObject({ palette, tags: ["Madder red", "Indigo"], width: 3024, height: 4032 });
  });
});

describe("removeGeneratedAsset", () => {
  it("checks the id, removes the student's own asset and refuses another's", async () => {
    expect(await actions.removeGeneratedAsset("")).toEqual(INVALID);
    expect(await actions.removeGeneratedAsset(42 as never)).toEqual(INVALID);
    // The seed has no generated assets: one of Aditi's own, as the motion ad tool saves it.
    const own = await db.writeTables((t) => {
      const asset = { id: "ad-test", owner_id: ID.aditi, project_id: ID.project.monsoon, kind: "motion_ad" as const, status: "ready" as const, storage_path: null, settings: {}, created_at: "2026-10-03T10:00:00.000Z" };
      t.generated_assets.push(asset);
      return asset;
    });
    expect(await actions.removeGeneratedAsset(own.id)).toEqual({ ok: true, value: null });
    expect((await db.readTables()).generated_assets.some((asset) => asset.id === own.id)).toBe(false);
    expect(await actions.removeGeneratedAsset(own.id)).toEqual({ ok: false, error: "That is not in your Studio." });
  });
});
