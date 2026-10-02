import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The local store's files: pictures shown in the page, videos with byte ranges, and Print
// Studio's PDF and TIFF exports as downloads. Each case uses a temporary store folder.

let dir: string;
let route: typeof import("./route");
let db: typeof import("@/lib/store/db");

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-files-"));
  process.env.NOTCH_DATA_DIR = dir;
  vi.resetModules();
  db = await import("@/lib/store/db");
  route = await import("./route");
});

afterEach(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

const get = (storagePath: string, headers: Record<string, string> = {}) =>
  route.GET(new Request(`http://localhost/api/files/${storagePath}`, { headers }), { params: Promise.resolve({ path: storagePath.split("/") }) });

describe("/api/files", () => {
  it("serves a PDF or TIFF export as a download", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.7\n...");
    const stored = await db.saveUpload("owner", "export-1", "pdf", pdf);
    const response = await get(stored);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe("attachment");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pdf);

    const tiff = new Uint8Array([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0]);
    const tif = await get(await db.saveUpload("owner", "export-2", "tif", tiff));
    expect(tif.headers.get("Content-Type")).toBe("image/tiff");
    expect(tif.headers.get("Content-Disposition")).toBe("attachment");
  });

  it("shows pictures in the page, and 404s for other types, missing files and paths outside the uploads", async () => {
    const png = await get(await db.saveUpload("owner", "item-1", "png", new Uint8Array([0x89, 0x50, 0x4e, 0x47])));
    expect(png.headers.get("Content-Type")).toBe("image/png");
    expect(png.headers.get("Content-Disposition")).toBeNull();
    await db.saveUpload("owner", "note", "html", new TextEncoder().encode("<script>alert(1)</script>"));
    expect((await get("owner/note.html")).status).toBe(404);
    expect((await get("owner/missing.pdf")).status).toBe(404);
    expect((await get("../notch.pdf")).status).toBe(404);
  });
});
