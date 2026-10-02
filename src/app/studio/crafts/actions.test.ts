import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ID } from "@/lib/mock";

// The craft study actions: public endpoints, so the input's shape is checked
// before the store sees it, and the edits refuse what the engines refuse, with their sentences.
// Run on a store in a temporary folder as the default student (Aditi; no request, no cookie).

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const INVALID_CHANGE = { ok: false, error: "Something in that change was not valid." };
const KORA = "00000000-0000-4000-8000-000000000205";
const INDIGO = "00000000-0000-4000-8000-000000000207";

let dir: string;
let crafts: typeof import("./actions");
let db: typeof import("@/lib/store/db");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-craft-actions-"));
  // db.ts reads NOTCH_DATA_DIR when it loads, so the modules load after it is set.
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  crafts = await import("./actions");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("craft study actions", () => {
  it("starts an empty study on the student's project and opens it", async () => {
    const result = await crafts.createCraftStudy({
      projectId: ID.project.monsoon,
      craft: "Test kalamkari",
      visitedOn: null,
    });
    if (!result.ok) throw new Error(result.error);
    expect(result.value.href).toBe(`/studio/crafts/${result.value.id}`);
    const doc = (await db.readTables()).craft_docs.find((row) => row.id === result.value.id);
    expect(doc).toMatchObject({ craft: "Test kalamkari", artisans: [], steps: [], motifs: [] });
  });

  it("refuses another student's project and a malformed date", async () => {
    expect(await crafts.createCraftStudy({ projectId: INDIGO })).toEqual({
      ok: false,
      error: expect.stringMatching(/not in your Studio/),
    });
    expect(await crafts.createCraftStudy({ projectId: KORA, visitedOn: "next week" })).toEqual({
      ok: false,
      error: "Enter the date of your visit, or leave it empty.",
    });
  });

  it("saves the page's fields and keeps placeholders as written", async () => {
    const started = await crafts.createCraftStudy({ projectId: ID.project.monsoon });
    if (!started.ok) throw new Error(started.error);
    const saved = await crafts.saveCraftStudy(started.value.id, {
      steps: [{ title: "Test step", notes: "[Notes: which blocks]", photo_item_ids: [] }],
      artisans: [{ name: "[Artisan name]", role: "Dyer", consent: false, credit_as: "" }],
    });
    expect(saved).toEqual({ ok: true, value: null });
    const doc = (await db.readTables()).craft_docs.find((row) => row.id === started.value.id);
    expect(doc?.steps[0].notes).toBe("[Notes: which blocks]");
    expect(doc?.artisans[0]).toEqual({ name: "[Artisan name]", role: "Dyer", consent: false, credit_as: "" });
  });

  it("checks the shape, the limits and the photos", async () => {
    const started = await crafts.createCraftStudy({ projectId: ID.project.monsoon });
    if (!started.ok) throw new Error(started.error);
    const id = started.value.id;
    expect(await crafts.saveCraftStudy(id, { artisans: [{ name: "A", role: "", credit_as: "" }] } as never)).toEqual(
      INVALID_CHANGE,
    );
    expect(await crafts.saveCraftStudy(id, { region: "x".repeat(121) })).toEqual({
      ok: false,
      error: "Shorten the region to 120 characters or fewer.",
    });
    expect(
      await crafts.saveCraftStudy(id, { steps: [{ title: "", notes: "", photo_item_ids: ["not-an-item"] }] }),
    ).toMatchObject({ ok: false });
    expect(await crafts.saveCraftStudy("", {})).toEqual(INVALID_CHANGE);
  });

  it("deletes the student's own study, and only theirs", async () => {
    const started = await crafts.createCraftStudy({ projectId: ID.project.monsoon });
    if (!started.ok) throw new Error(started.error);
    expect(await crafts.removeCraftStudy(started.value.id)).toEqual({ ok: true, value: null });
    expect(await crafts.removeCraftStudy(started.value.id)).toEqual({
      ok: false,
      error: "That craft study is not in your Studio.",
    });
  });
});
