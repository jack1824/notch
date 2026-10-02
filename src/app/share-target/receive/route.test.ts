import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_SHARE_FILES } from "@/lib/share";

// The share target's receiving route: what Android's share sheet posts, saved before the share
// page opens. Run on a store in a temporary folder, as the default student (no request, so no
// persona cookie), with the network replaced.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/link-preview", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/link-preview")>()),
  previewLink: vi.fn(),
}));

let dir: string;
let route: typeof import("./route");
let db: typeof import("@/lib/store/db");
let preview: typeof import("@/lib/link-preview");

/** A PNG's first bytes: enough for the type and size checks. */
function png(width = 900, height = 1200): File {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return new File([bytes], "IMG_2041.png", { type: "image/png" });
}

/** A phone's HEIC photo, which Notch does not keep. */
const heic = () => new File(["ftypheic not a picture Notch keeps"], "IMG_2042.heic", { type: "image/heic" });

function share(fields: Record<string, string | File | (string | File)[]>, headers: Record<string, string> = {}) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) body.append(name, one);
  return new Request("http://localhost:3000/share-target/receive", {
    method: "POST",
    body,
    headers: { "Sec-Fetch-Site": "same-origin", ...headers },
  });
}

/** Where the 303 sends the browser, as search params. */
function landing(response: Response): URLSearchParams {
  expect(response.status).toBe(303);
  const location = response.headers.get("location") ?? "";
  expect(location.startsWith("/share-target?")).toBe(true);
  return new URL(location, "http://localhost").searchParams;
}

const itemOf = async (id: string) => (await db.readTables()).items.find((item) => item.id === id);
const itemCount = async () => (await db.readTables()).items.length;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-share-"));
  // db.ts reads NOTCH_DATA_DIR when it loads, so the modules load after it is set.
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  preview = await import("@/lib/link-preview");
  route = await import("./route");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.mocked(preview.previewLink).mockReset();
});

describe("who may post", () => {
  it("refuses a post from another site, saving nothing", async () => {
    const before = await itemCount();
    for (const site of ["cross-site", "same-site"]) {
      const response = await route.POST(share({ text: "Test https://example.com" }, { "Sec-Fetch-Site": site }));
      expect(response.status).toBe(403);
    }
    expect(await itemCount()).toBe(before);
    expect(preview.previewLink).not.toHaveBeenCalled();
  });

  it("refuses another site's Origin from a browser without Fetch Metadata, saving nothing", async () => {
    const before = await itemCount();
    for (const origin of ["https://evil.example", "null", "http://localhost:3001"]) {
      const request = share({ text: "Test https://example.com" }, { Origin: origin });
      request.headers.delete("sec-fetch-site");
      expect((await route.POST(request)).status).toBe(403);
    }
    expect(await itemCount()).toBe(before);
    expect(preview.previewLink).not.toHaveBeenCalled();
  });

  it("takes this server's own Origin, by its host or the forwarded one, and trusts Fetch Metadata over Origin", async () => {
    const own = share({ text: "Test note from its own origin" }, { Origin: "http://localhost:3000" });
    own.headers.delete("sec-fetch-site");
    expect(landing(await route.POST(own)).getAll("item")).toHaveLength(1);

    const tunnel = share(
      { text: "Test note through a tunnel" },
      { Origin: "https://notch-test.example", "X-Forwarded-Host": "notch-test.example" },
    );
    tunnel.headers.delete("sec-fetch-site");
    expect(landing(await route.POST(tunnel)).getAll("item")).toHaveLength(1);

    const marked = share({ text: "Test note marked same-origin" }, { Origin: "null" });
    expect(landing(await route.POST(marked)).getAll("item")).toHaveLength(1);
  });

  it("takes the app's own share, an older Chrome's (none) and a post without the header", async () => {
    for (const site of ["same-origin", "none", null]) {
      const request = share({ text: `Test note from ${site}` });
      if (site === null) request.headers.delete("sec-fetch-site");
      else request.headers.set("sec-fetch-site", site);
      expect(landing(await route.POST(request)).getAll("item")).toHaveLength(1);
    }
  });
});

describe("pictures", () => {
  it("saves a shared picture to the Swatchbook, colors to be read by the page", async () => {
    const params = landing(await route.POST(share({ images: png(), title: "Test share, rangoli" })));
    const [id] = params.getAll("item");
    const item = await itemOf(id);
    expect(item).toMatchObject({
      kind: "image",
      source: "share_sheet",
      source_label: null,
      title: "Test share, rangoli",
      width: 900,
      height: 1200,
      palette: [],
    });
    expect(item?.storage_path).toMatch(new RegExp(`/${id}\\.png$`));
  });

  it("saves several, counts the ones it could not keep, and says why when none were kept", async () => {
    const params = landing(await route.POST(share({ images: [png(), heic(), png(1600, 900)] })));
    expect(params.getAll("item")).toHaveLength(2);
    expect(params.get("refused")).toBe("1");
    expect(params.get("capped")).toBeNull();

    expect(landing(await route.POST(share({ images: heic() }))).get("error")).toBe("type");
  });

  it("keeps the shared page's address and site with a picture shared from a web page", async () => {
    const params = landing(await route.POST(share({ images: png(), text: "https://www.vogue.com/article/khadi" })));
    expect(await itemOf(params.getAll("item")[0])).toMatchObject({
      kind: "image",
      source: "web",
      source_label: "vogue.com",
      url: "https://www.vogue.com/article/khadi",
    });
    expect(preview.previewLink).not.toHaveBeenCalled();
  });

  it("keeps the shared page's address without its tracking parameters, as a link capture does", async () => {
    const link = "https://www.instagram.com/p/DbsBULrBWFx/?igsh=MWQ1ZGUxMzBkMTJ3&utm_source=ig_web_copy_link#top";
    const params = landing(await route.POST(share({ images: png(), text: link })));
    expect(await itemOf(params.getAll("item")[0])).toMatchObject({
      kind: "image",
      source: "instagram",
      url: "https://www.instagram.com/p/DbsBULrBWFx/",
    });

    const web = landing(await route.POST(share({ images: png(), text: "https://www.vogue.com/article/khadi?utm_medium=social&page=2" })));
    expect(await itemOf(web.getAll("item")[0])).toMatchObject({ url: "https://www.vogue.com/article/khadi?page=2", source_label: "vogue.com" });
  });

  it("saves the link when none of the pictures shared with it could be kept", async () => {
    vi.mocked(preview.previewLink).mockResolvedValueOnce({
      pageUrl: "https://example.com/khadi",
      source: "web",
      sourceLabel: "example.com",
      title: "Khadi",
      imageAlt: null,
      image: null,
      problem: "no_image",
    });
    const params = landing(await route.POST(share({ images: heic(), text: "Test share https://example.com/khadi" })));
    expect(preview.previewLink).toHaveBeenCalledWith("https://example.com/khadi");
    expect(params.get("error")).toBeNull();
    expect(params.get("refused")).toBe("1");
    expect(params.get("capped")).toBeNull();
    expect(params.get("notice")).toBe("no_image");
    expect(await itemOf(params.getAll("item")[0])).toMatchObject({ kind: "link", url: "https://example.com/khadi" });
  });

  it(`saves at most ${MAX_SHARE_FILES}, counts the rest as refused, and says how many went past the limit`, async () => {
    const files = Array.from({ length: MAX_SHARE_FILES + 2 }, () => png());
    const params = landing(await route.POST(share({ images: files })));
    expect(params.getAll("item")).toHaveLength(MAX_SHARE_FILES);
    expect(params.get("refused")).toBe("2");
    expect(params.get("capped")).toBe("2");

    const mixed = landing(await route.POST(share({ images: [heic(), ...files] })));
    expect(mixed.getAll("item")).toHaveLength(MAX_SHARE_FILES - 1);
    expect(mixed.get("refused")).toBe("4");
    expect(mixed.get("capped")).toBe("3");
  });

  it("refuses a share larger than every picture at its limit before reading it", async () => {
    const request = share({ text: "Test" }, { "Content-Length": String(200 * 1024 * 1024) });
    expect(landing(await route.POST(request)).get("error")).toBe("size");
  });
});

describe("links and text", () => {
  it("saves a shared pin link with its picture, the words around it as the note", async () => {
    vi.mocked(preview.previewLink).mockResolvedValueOnce({
      pageUrl: "https://www.pinterest.com/pin/492933121692316490/",
      source: "pinterest",
      sourceLabel: "Maria",
      title: "Ajrakh block print",
      imageAlt: null,
      image: { bytes: new Uint8Array(await png(931, 816).arrayBuffer()), mime: "image/png", extension: "png", width: 931, height: 816, url: "https://i.pinimg.com/x.png" },
      problem: null,
    });
    const params = landing(await route.POST(share({ text: "Test share, a pin https://pin.it/0uHvk6o" })));
    expect(preview.previewLink).toHaveBeenCalledWith("https://pin.it/0uHvk6o");
    expect(params.get("notice")).toBeNull();
    expect(await itemOf(params.getAll("item")[0])).toMatchObject({
      kind: "image",
      source: "pinterest",
      source_label: "Maria",
      url: "https://www.pinterest.com/pin/492933121692316490/",
      note: "Test share, a pin",
    });
  });

  it("saves a link whose picture could not be fetched, and tells the page why", async () => {
    vi.mocked(preview.previewLink).mockResolvedValueOnce({
      pageUrl: "https://www.instagram.com/p/DbsBULrBWFx/",
      source: "instagram",
      sourceLabel: null,
      title: null,
      imageAlt: null,
      image: null,
      problem: "instagram_hidden",
    });
    const params = landing(await route.POST(share({ text: "https://www.instagram.com/p/DbsBULrBWFx/?igsh=abc" })));
    expect(params.get("notice")).toBe("instagram_hidden");
    expect(await itemOf(params.getAll("item")[0])).toMatchObject({ kind: "link", source: "instagram" });
  });

  it("keeps a link Notch must not open as a note, so the share is not lost", async () => {
    const { LinkError } = preview;
    vi.mocked(preview.previewLink).mockRejectedValueOnce(new LinkError("blocked_address"));
    const params = landing(await route.POST(share({ text: "Test http://192.168.1.5:3000/studio" })));
    expect(await itemOf(params.getAll("item")[0])).toMatchObject({
      kind: "note",
      note: "Test http://192.168.1.5:3000/studio",
      source: "share_sheet",
    });
  });

  it("saves plain text as a note, read from a text file when Chrome sends one", async () => {
    const typed = landing(await route.POST(share({ text: "Test: khadi at 60 count" })));
    expect(await itemOf(typed.getAll("item")[0])).toMatchObject({ kind: "note", note: "Test: khadi at 60 count" });

    const file = new File(["Test: a note from a text file"], "note.txt", { type: "text/plain" });
    const sent = landing(await route.POST(share({ text: file })));
    expect(await itemOf(sent.getAll("item")[0])).toMatchObject({ kind: "note", note: "Test: a note from a text file" });
  });

  it("says nothing came through for an empty share", async () => {
    const before = await itemCount();
    expect(landing(await route.POST(share({ title: "", text: "   " }))).get("error")).toBe("nothing");
    expect(await itemCount()).toBe(before);
  });
});

describe("GET", () => {
  it("sends an address opened directly to the share page", () => {
    const response = route.GET();
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/share-target");
  });
});
