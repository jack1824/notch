import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_EXPORT_BYTES } from "../files";
import { ID } from "../mock";
import type { PreflightCheck } from "../preflight/types";
import { LINK_PROBLEM_TEXT } from "../saving";
import type { ResearchItemFields } from "./edits-research";

// The server-only saves step 3 added, on a store in a temporary folder as the default student
// (Aditi): research saves, print exports and removing a generated asset, plus what every
// saved item now says about its credit and site. The network is replaced.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../link-preview", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../link-preview")>()),
  previewLink: vi.fn(),
  safeGet: vi.fn(),
}));

let dir: string;
let student: typeof import("./student");
let db: typeof import("./db");
let preview: typeof import("../link-preview");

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
  dir = await mkdtemp(path.join(tmpdir(), "notch-student-toolkit-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("./db");
  student = await import("./student");
  preview = await import("../link-preview");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.mocked(preview.previewLink).mockReset();
  vi.mocked(preview.safeGet).mockReset();
});

describe("saved items say where they came from", () => {
  it("names the platform and the credit, and keeps a shared page's address without tracking", async () => {
    const result = await student.storeImageItem({
      bytes: png(10, 10),
      source: "pinterest",
      sourceLabel: "Test pinner",
      url: "https://www.pinterest.com/pin/1/?utm_source=x&invite_code=abc#top",
    });
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toMatchObject({ site: "Pinterest", credit: "Test pinner" });
    expect((await itemOf(result.value.id))?.url).toBe("https://www.pinterest.com/pin/1/");
  });

  it("names a website by its host, and an upload by nothing", async () => {
    expect(student.siteOf({ source: "web", url: "https://www.vogue.com/article/x" })).toBe("vogue.com");
    expect(student.siteOf({ source: "instagram", url: null })).toBe("Instagram");
    expect(student.siteOf({ source: "upload", url: null })).toBeNull();
    expect(student.siteOf({ source: "web", url: "not a url" })).toBeNull();
    const bad = await student.storeImageItem({ bytes: png(10, 10), source: "upload", url: "not an address" });
    expect(bad.ok && (await itemOf(bad.value.id))?.url).toBeNull();
  });
});

describe("storeResearchItem", () => {
  const fields = (ref: string): ResearchItemFields => ({
    url: "https://www.metmuseum.org/art/collection/search/445245",
    title: "Test palampore",
    source_label: "The Metropolitan Museum of Art",
    credit: "Palampore, India (Coromandel Coast), The Met, public domain",
    licence: "CC0",
    source_ref: ref,
  });

  it("saves the API's picture when the record allows it, from an allowed host only", async () => {
    vi.mocked(preview.safeGet).mockResolvedValue({
      url: new URL("https://images.metmuseum.org/x.png"),
      status: 200,
      headers: {},
      body: png(640, 800),
      truncated: false,
    });
    const result = await student.storeResearchItem({
      fields: fields("met:445245"),
      saveVia: "api_image",
      imageUrl: "https://images.metmuseum.org/x.png",
      imageHosts: ["images.metmuseum.org"],
      projectId: ID.project.monsoon,
      stage: "research",
    });
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toMatchObject({ alreadySaved: false, notice: null, item: { kind: "image", width: 640, height: 800, credit: fields("").credit } });
    expect(await itemOf(result.value.item.id)).toMatchObject({
      source: "research",
      source_ref: "met:445245",
      licence: "CC0",
      note: null,
      alt_text: null,
      tags: [],
    });
    expect(await uploads()).toContain(`${result.value.item.id}.png`);
    const links = (await db.readTables()).project_items.filter((link) => link.item_id === result.value.item.id);
    expect(links).toMatchObject([{ project_id: ID.project.monsoon, stage: "research" }]);
    expect(preview.previewLink).not.toHaveBeenCalled();

    // Saved again: the same item, nothing new.
    const count = (await db.readTables()).items.length;
    const again = await student.storeResearchItem({ fields: fields("met:445245"), saveVia: "api_image", imageUrl: "https://images.metmuseum.org/x.png", imageHosts: ["images.metmuseum.org"] });
    expect(again.ok && again.value).toMatchObject({ alreadySaved: true, item: { id: result.value.item.id } });
    expect((await db.readTables()).items).toHaveLength(count);
  });

  it("never fetches a picture from a host the adapter does not allow; the page's picture stands in", async () => {
    vi.mocked(preview.previewLink).mockResolvedValue({
      pageUrl: fields("").url,
      source: "web",
      sourceLabel: "metmuseum.org",
      title: "Not used",
      imageAlt: null,
      image: { bytes: png(300, 300), mime: "image/png", extension: "png", width: 300, height: 300, url: "https://x/y.png" },
      problem: null,
    });
    const result = await student.storeResearchItem({
      fields: fields("met:1"),
      saveVia: "api_image",
      imageUrl: "https://evil.example/x.png",
      imageHosts: ["images.metmuseum.org"],
    });
    if (!result.ok) throw new Error(result.error);
    expect(preview.safeGet).not.toHaveBeenCalled();
    // The item keeps the resource's own title and publisher, not the preview's.
    expect(await itemOf(result.value.item.id)).toMatchObject({ kind: "image", title: "Test palampore", source_label: "The Metropolitan Museum of Art" });
  });

  it("saves a link with the reason when the page has no picture, and a plain link for link_only", async () => {
    vi.mocked(preview.previewLink).mockResolvedValue({
      pageUrl: fields("").url,
      source: "web",
      sourceLabel: null,
      title: null,
      imageAlt: null,
      image: null,
      problem: "refused",
    });
    const previewed = await student.storeResearchItem({ fields: fields("vam:O1"), saveVia: "page_preview" });
    expect(previewed.ok && previewed.value).toMatchObject({ notice: LINK_PROBLEM_TEXT.refused, item: { kind: "link", imageSrc: null } });
    const linked = await student.storeResearchItem({ fields: fields("doi:10.1/x"), saveVia: "link_only" });
    expect(linked.ok && linked.value).toMatchObject({ notice: null, item: { kind: "link" } });
    expect(preview.previewLink).toHaveBeenCalledTimes(1);
  });

  it("refuses a resource without a page, saving nothing", async () => {
    const count = (await db.readTables()).items.length;
    expect(await student.storeResearchItem({ fields: { ...fields("x:1"), url: "ftp://x" }, saveVia: "link_only" })).toEqual({
      ok: false,
      error: "That resource has no page to save.",
    });
    expect((await db.readTables()).items).toHaveLength(count);
  });
});

describe("storePrintExport", () => {
  const checks: PreflightCheck[] = [{ id: "seamless_edges", status: "pass", title: "Seamless edges", message: "All four edges line up.", detail: {} }];

  it("saves the file under the export's id and records the row", async () => {
    const result = await student.storePrintExport({ bytes: png(3307, 3307), projectId: ID.project.monsoon, preset: "fabric_sample", sourceItemId: ID.item.ajrakh, preflight: checks });
    if (!result.ok) throw new Error(result.error);
    expect(result.value.storagePath).toBe(`${ID.aditi}/${result.value.id}.png`);
    expect(await uploads()).toContain(`${result.value.id}.png`);
    const row = (await db.readTables()).print_exports.find((candidate) => candidate.id === result.value.id);
    expect(row).toMatchObject({ preset: "fabric_sample", source_item_id: ID.item.ajrakh, partner_id: null });
  });

  it("takes a PDF, refuses other files, and removes the file when the row is refused", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n...");
    const saved = await student.storePrintExport({ bytes: pdf, projectId: null, preset: "a3_jury_board", sourceItemId: ID.item.ajrakh, preflight: [] });
    expect(saved.ok && saved.value.storagePath).toMatch(/\.pdf$/);
    expect(await student.storePrintExport({ bytes: new TextEncoder().encode("<svg/>"), projectId: null, preset: "a3_jury_board", sourceItemId: ID.item.ajrakh, preflight: [] })).toEqual({
      ok: false,
      error: "Export it as PNG, JPEG, PDF or TIFF.",
    });
    const before = await uploads();
    const blocked = await student.storePrintExport({
      bytes: png(10, 10),
      projectId: null,
      preset: "fabric_sample",
      sourceItemId: ID.item.ajrakh,
      preflight: [{ ...checks[0], status: "error" }],
    });
    expect(blocked).toEqual({ ok: false, error: "Fix the errors in the print check before you export." });
    expect(await uploads()).toEqual(before);
  });

  it("takes an uncompressed TIFF of a 28 cm tile at 300 DPI (about 33 MB), and refuses one over 50 MB", async () => {
    const tiff = (bytes: number) => {
      const file = new Uint8Array(bytes);
      file.set([0x49, 0x49, 0x2a, 0]);
      return file;
    };
    const big = await student.storePrintExport({ bytes: tiff(3307 * 3307 * 3), projectId: null, preset: "fabric_sample", sourceItemId: ID.item.ajrakh, preflight: checks });
    expect(big.ok && big.value.storagePath).toMatch(/\.tif$/);
    expect(await student.storePrintExport({ bytes: tiff(MAX_EXPORT_BYTES + 1), projectId: null, preset: "fabric_sample", sourceItemId: ID.item.ajrakh, preflight: checks })).toEqual({
      ok: false,
      error: "That export is over 50 MB. Export it as a PNG, or at a lower DPI.",
    });
  });
});

describe("deleteGeneratedAsset", () => {
  it("removes the row and its file", async () => {
    const id = "asset-test-1";
    const storagePath = await db.saveUpload(ID.aditi, id, "mp4", new Uint8Array([1, 2, 3]));
    await db.writeTables((t) => {
      t.generated_assets.push({ id, owner_id: ID.aditi, project_id: ID.project.monsoon, kind: "motion_ad", status: "ready", storage_path: storagePath, settings: {}, created_at: "2026-10-03T10:00:00.000Z" });
    });
    expect(await uploads()).toContain(`${id}.mp4`);
    expect(await student.deleteGeneratedAsset(id)).toEqual({ ok: true, value: null });
    expect((await db.readTables()).generated_assets.some((asset) => asset.id === id)).toBe(false);
    expect(await uploads()).not.toContain(`${id}.mp4`);
    expect(await student.deleteGeneratedAsset(id)).toEqual({ ok: false, error: "That is not in your Studio." });
  });
});
