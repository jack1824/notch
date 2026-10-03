import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The local portfolio folder (round 3, M6) on a store in a temporary folder: publishing copies
// a page's pictures, an update removes stale copies, unpublishing removes the folder, and the
// /api/portfolio route serves a picture only while it is on a published page (copying a
// missing one on first request).

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let dir: string;
let db: typeof import("./db");
let files: typeof import("./portfolio-files");
let edits: typeof import("./edits");
let route: typeof import("@/app/api/portfolio/[...path]/route");
let student: typeof import("./student");

const ctx = { now: "2026-10-03T10:00:00.000Z", newId: () => crypto.randomUUID() };

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-portfolio-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("./db");
  files = await import("./portfolio-files");
  edits = await import("./edits");
  student = await import("./student");
  route = await import("@/app/api/portfolio/[...path]/route");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

const get = (parts: string[]) => route.GET(new Request("http://localhost/api/portfolio"), { params: Promise.resolve({ path: parts }) });

/** Aditi's new project with a brief and two stored final looks, on disk. */
async function project() {
  const t = await db.readTables();
  const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
  return db.writeTables(async (tables) => {
    const made = edits.createProject(tables, owner, { title: `Folder ${crypto.randomUUID().slice(0, 6)}`, color: "#2F3B2C" }, ctx);
    edits.setStageBody(tables, owner, made.id, "brief", "Brief.", ctx);
    const pictures = [];
    for (const name of ["one", "two"]) {
      const id = crypto.randomUUID();
      const storagePath = await db.saveUpload(owner.id, id, "png", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const item = edits.addItem(tables, owner, { id, kind: "image", source: "upload", storage_path: storagePath, title: name }, ctx);
      edits.linkItem(tables, owner, item.id, made.id, "final", ctx);
      pictures.push(item);
    }
    return { project: made, owner, pictures };
  });
}

const folder = (ownerId: string, projectId: string) => path.join(dir, "portfolio", ownerId, projectId);

describe("the portfolio folder", () => {
  it("copies on publish, removes stale copies on update, and removes the folder on unpublish", async () => {
    const { project: made, owner, pictures } = await project();
    expect((await student.publishWithFiles(made.id)).ok).toBe(true);
    const names = pictures.map((picture) => path.basename(picture.storage_path!)).sort();
    expect((await readdir(folder(owner.id, made.id))).sort()).toEqual(names);

    await db.writeTables((t) => edits.unlinkItem(t, owner, pictures[1].id, made.id, "final", ctx));
    await files.syncPortfolioProjects([made.id]);
    expect(await readdir(folder(owner.id, made.id))).toEqual([names.find((name) => name.startsWith(pictures[0].id))]);

    expect((await student.unpublishWithFiles(made.id)).ok).toBe(true);
    expect(existsSync(folder(owner.id, made.id))).toBe(false);
  });

  it("serves a page's picture only while published, copying a missing one lazily", async () => {
    const { project: made, owner, pictures } = await project();
    const name = path.basename(pictures[0].storage_path!);
    expect((await get([owner.id, made.id, name])).status).toBe(404); // not published
    await db.writeTables((t) => edits.publishProject(t, owner, made.id, ctx));
    const response = await get([owner.id, made.id, name]);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(existsSync(path.join(folder(owner.id, made.id), name))).toBe(true);
    // A picture that is not on the page, a path outside the folder, an odd shape: 404.
    const loose = crypto.randomUUID();
    await mkdir(folder(owner.id, made.id), { recursive: true });
    await writeFile(path.join(folder(owner.id, made.id), `${loose}.png`), "x");
    expect((await get([owner.id, made.id, `${loose}.png`])).status).toBe(404);
    expect((await get([owner.id, made.id, "..", "x.png"])).status).toBe(404);
    expect((await get([owner.id, "..", name])).status).toBe(404);
    expect((await get(["someone", made.id, name])).status).toBe(404);
    expect((await get([owner.id, made.id, name.replace(".png", ".svg")])).status).toBe(404);
  });

  it("deletes a project's folder and an item's copies with them", async () => {
    const { project: made, owner, pictures } = await project();
    await student.publishWithFiles(made.id);
    expect((await student.deleteItemWithFiles(pictures[1].id)).ok).toBe(true);
    expect((await readdir(folder(owner.id, made.id))).some((file) => file.startsWith(pictures[1].id))).toBe(false);
    expect(existsSync(path.join(dir, "uploads", pictures[1].storage_path!))).toBe(false);
    expect((await student.deleteProjectWithFiles(made.id)).ok).toBe(true);
    expect(existsSync(folder(owner.id, made.id))).toBe(false);
  });
});
