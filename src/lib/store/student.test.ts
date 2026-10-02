import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ID } from "../mock";
import { IMAGE_TYPE_REFUSED, LINK_PROBLEM_TEXT } from "../saving";

// The server-only saves on a store in a temporary folder, as the default student (no request,
// so no persona cookie). The network is replaced: previewLink answers what each case needs.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../link-preview", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../link-preview")>()),
  previewLink: vi.fn(),
}));

let dir: string;
let student: typeof import("./student");
let db: typeof import("./db");
let preview: typeof import("../link-preview");

/** A PNG's first bytes: enough for the type and size checks. */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

const uploads = async () => readdir(path.join(dir, "uploads", ID.aditi)).catch(() => [] as string[]);
const itemOf = async (id: string) => (await db.readTables()).items.find((item) => item.id === id);

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-student-"));
  // db.ts reads NOTCH_DATA_DIR when it loads, so the modules load after it is set.
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("./db");
  student = await import("./student");
  preview = await import("../link-preview");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

// A block body: a function returned from beforeEach would run as the test's cleanup.
beforeEach(() => {
  vi.mocked(preview.previewLink).mockReset();
});

describe("storeImageItem", () => {
  it("saves the file under the new item and names the palette the browser read", async () => {
    const result = await student.storeImageItem({
      bytes: png(900, 1200),
      source: "upload",
      palette: ["#943128", "#2E3883", "#8e3329"],
      tags: ["Someday"],
      note: "Test upload",
      projectId: ID.project.kolam,
      canvas: { x: 40, y: 40, rotation: 1 },
    });
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toMatchObject({
      kind: "image",
      imageSrc: `/api/files/${ID.aditi}/${result.value.id}.png`,
      width: 900,
      height: 1200,
      palette: [
        { name: "Madder red", hex: "#943128" },
        { name: "Indigo", hex: "#2E3883" },
      ],
    });
    expect(await itemOf(result.value.id)).toMatchObject({ tags: ["Madder red", "Indigo", "Someday"], note: "Test upload" });
    expect(await uploads()).toContain(`${result.value.id}.png`);
    const links = (await db.readTables()).project_items.filter((link) => link.item_id === result.value.id);
    expect(links).toMatchObject([{ project_id: ID.project.kolam, stage: null }]);
  });

  it("keeps the browser's size over the file's, and refuses what is not a picture", async () => {
    const sized = await student.storeImageItem({ bytes: png(10, 10), source: "camera", width: 3024, height: 4032 });
    expect(sized.ok && sized.value).toMatchObject({ width: 3024, height: 4032 });
    const before = await uploads();
    expect(await student.storeImageItem({ bytes: new TextEncoder().encode("<svg/>"), source: "upload" })).toEqual({
      ok: false,
      error: IMAGE_TYPE_REFUSED,
    });
    expect(await uploads()).toEqual(before);
  });

  it("removes the file when the item does not save", async () => {
    const before = await uploads();
    const result = await student.storeImageItem({ bytes: png(10, 10), source: "upload", projectId: "not-a-project" });
    expect(result).toEqual({ ok: false, error: "That project is not in your Studio." });
    expect(await uploads()).toEqual(before);
  });
});

describe("storeLinkItem", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x04, 0x50, 0x02, 0xe0, 3]);

  it("saves the picture behind a link with its credit", async () => {
    vi.mocked(preview.previewLink).mockResolvedValue({
      pageUrl: "https://www.pinterest.com/pin/325033298129281736/",
      source: "pinterest",
      sourceLabel: "Test pinner",
      title: "Test ajrakh checks",
      imageAlt: "Not the student's words",
      image: { bytes: jpeg, mime: "image/jpeg", extension: "jpg", width: 736, height: 1104, url: "https://i.pinimg.com/x.jpg" },
      problem: null,
    });
    const result = await student.storeLinkItem({ url: "Look https://pin.it/x", note: "Test note", tags: ["Someday"] });
    if (!result.ok) throw new Error(result.error);
    expect(result.value.notice).toBeNull();
    expect(result.value.item).toMatchObject({ kind: "image", width: 736, height: 1104, palette: [] });
    expect(await itemOf(result.value.item.id)).toMatchObject({
      kind: "image",
      url: "https://www.pinterest.com/pin/325033298129281736/",
      source: "pinterest",
      source_label: "Test pinner",
      title: "Test ajrakh checks",
      alt_text: null,
      note: "Test note",
    });
    expect(await uploads()).toContain(`${result.value.item.id}.jpg`);
    expect(vi.mocked(preview.previewLink)).toHaveBeenCalledWith("Look https://pin.it/x");
  });

  it("saves a link with a notice when the picture could not be fetched, then takes the student's picture", async () => {
    vi.mocked(preview.previewLink).mockResolvedValue({
      pageUrl: "https://www.etsy.com/listing/1",
      source: "web",
      sourceLabel: "etsy.com",
      title: null,
      imageAlt: null,
      image: null,
      problem: "refused",
    });
    const result = await student.storeLinkItem({ url: "https://www.etsy.com/listing/1", title: "Test kota saree" });
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toMatchObject({ notice: LINK_PROBLEM_TEXT.refused, item: { kind: "link", imageSrc: null } });
    expect(await itemOf(result.value.item.id)).toMatchObject({ title: "Test kota saree", source_label: "etsy.com" });

    const attached = await student.storeAttachedImage(result.value.item.id, { bytes: png(800, 1000), palette: ["#2E3A87"] });
    if (!attached.ok) throw new Error(attached.error);
    expect(attached.value).toMatchObject({ kind: "image", width: 800, height: 1000, palette: [{ name: "Indigo", hex: "#2E3A87" }] });
    expect(await itemOf(result.value.item.id)).toMatchObject({
      url: "https://www.etsy.com/listing/1",
      source: "web",
      source_label: "etsy.com",
      title: "Test kota saree",
    });
    // A picture now: a second picture is refused, and its file is left as it was.
    const files = await uploads();
    expect(await student.storeAttachedImage(result.value.item.id, { bytes: png(1, 1) })).toEqual({
      ok: false,
      error: "That item has its picture already.",
    });
    expect(await uploads()).toEqual(files);
  });

  it("refuses an address it must not open, saving nothing", async () => {
    vi.mocked(preview.previewLink).mockRejectedValue(new preview.LinkError("blocked_address"));
    const count = (await db.readTables()).items.length;
    expect(await student.storeLinkItem({ url: "http://10.0.0.1/" })).toEqual({
      ok: false,
      error: LINK_PROBLEM_TEXT.blocked_address,
    });
    expect((await db.readTables()).items).toHaveLength(count);
  });
});

describe("storeNoteItem", () => {
  it("saves a note and refuses an empty one", async () => {
    const result = await student.storeNoteItem({ note: " Test mordant first ", source: "share_sheet" });
    expect(result.ok && result.value).toMatchObject({ kind: "note", imageSrc: null, width: 1140, height: 720 });
    expect(await student.storeNoteItem({ note: "  " })).toEqual({ ok: false, error: "Write the note first." });
  });

  it("refuses to attach a picture to another student's item", async () => {
    expect(await student.storeAttachedImage(ID.item.workwearBoard, { bytes: png(1, 1) })).toEqual({
      ok: false,
      error: "That item is not in your Swatchbook.",
    });
  });
});

describe("storeAttachedImage, two adds at once", () => {
  it("lets the first win and keeps the picture the item points to", async () => {
    vi.mocked(preview.previewLink).mockResolvedValue({
      pageUrl: "https://www.etsy.com/listing/2",
      source: "web",
      sourceLabel: "etsy.com",
      title: null,
      imageAlt: null,
      image: null,
      problem: "refused",
    });
    const link = await student.storeLinkItem({ url: "https://www.etsy.com/listing/2", title: "Test race" });
    if (!link.ok) throw new Error(link.error);
    const before = await uploads();

    // Two tabs (the share page and the Swatchbook) adding the picture together.
    const results = await Promise.all([
      student.storeAttachedImage(link.value.item.id, { bytes: png(800, 1000) }),
      student.storeAttachedImage(link.value.item.id, { bytes: png(800, 1000) }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, error: "That item has its picture already." });

    const item = await itemOf(link.value.item.id);
    expect(item?.kind).toBe("image");
    const added = (await uploads()).filter((file) => !before.includes(file));
    // The saved picture's file is there, and the losing attempt left nothing behind.
    expect(added).toEqual([path.basename(item!.storage_path!)]);
    expect(added[0]).toMatch(new RegExp(`^${link.value.item.id}-[0-9a-f]{8}\\.png$`));
  });
});
