import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ID } from "@/lib/mock";
import type { PreflightCheck } from "@/lib/preflight/types";
import { editContext, tagItem } from "@/lib/store/edits";
import { createColorway } from "@/lib/store/edits-toolkit";

// "Save repeat": the tile and the repeats row are saved together or not at all, whatever the
// page sends (a public endpoint). Run on a store in a temporary folder, as the default
// student (Aditi), whose Monsoon project offers the tool in its "develop" stage.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const INVALID = { ok: false, error: "Something in that repeat was not valid." };

let dir: string;
let actions: typeof import("./actions");
let db: typeof import("@/lib/store/db");

function png(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

const CHECKS: PreflightCheck[] = [
  { id: "seamless_edges", status: "pass", title: "Seamless edges", message: "All four edges line up.", detail: { checked: true } },
  { id: "fabric_width", status: "pass", title: "Fits 44 inch fabric", message: "4 full tiles.", detail: { fullTiles: 4 } },
];

function meta(overrides: Record<string, unknown> = {}) {
  return {
    repeatId: null,
    projectId: ID.project.monsoon,
    stage: "develop",
    motifItemId: ID.item.ajrakh,
    layout: "half_drop",
    offsetXPct: 0,
    offsetYPct: 50,
    tileWidthCm: 28,
    tileHeightCm: 28,
    dpi: 300,
    settings: { scale: 100, rotation: 0, spacing: 20, background: "#E6DCC8", fabric_width_cm: 112 },
    preflight: CHECKS,
    title: "Test repeat tile, half-drop, 28 x 28 cm, 300 DPI",
    ...overrides,
  };
}

function form(fields: Record<string, unknown>, file: File | null = new File([png(3307, 3308)], "tile.png", { type: "image/png" })) {
  const data = new FormData();
  data.set("meta", JSON.stringify(fields));
  if (file) data.set("file", file);
  data.set("width", "3307");
  data.set("height", "3308");
  data.append("palette", "#E6DCC8");
  data.append("palette", "#8E3328");
  return data;
}

async function uploads(): Promise<string[]> {
  try {
    return await readdir(path.join(dir, "uploads", ID.aditi));
  } catch {
    return [];
  }
}

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-repeat-actions-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  actions = await import("./actions");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("saveRepeat", () => {
  it("saves a new repeat with its tile in the project's stage", async () => {
    const result = await actions.saveRepeat(form(meta()));
    if (!result.ok) throw new Error(result.error);
    const t = await db.readTables();
    const repeat = t.repeats.find((row) => row.id === result.value.repeatId)!;
    expect(repeat).toMatchObject({ project_id: ID.project.monsoon, layout: "half_drop", tile_w_cm: 28, output_item_id: result.value.outputItemId });
    expect(repeat.preflight?.map((check) => check.id)).toEqual(["seamless_edges", "fabric_width"]);
    const item = t.items.find((row) => row.id === result.value.outputItemId)!;
    expect(item).toMatchObject({ kind: "image", title: "Test repeat tile, half-drop, 28 x 28 cm, 300 DPI", width: 3307, height: 3308 });
    expect(item.palette.map((color) => color.name)).toEqual(["Raw khadi", "Madder red"]);
    expect(t.project_items).toContainEqual(expect.objectContaining({ item_id: item.id, project_id: ID.project.monsoon, stage: "develop" }));
    expect(result.value.outputSrc).toBe(`/api/files/${ID.aditi}/${item.id}.png`);
  });

  it("updates a saved repeat's settings without a new tile", async () => {
    const before = (await db.readTables()).items.length;
    const result = await actions.saveRepeat(form(meta({ repeatId: ID.toolkit.bagruRepeat, layout: "brick", offsetXPct: 50, offsetYPct: 0 }), null));
    if (!result.ok) throw new Error(result.error);
    const t = await db.readTables();
    expect(t.repeats.find((row) => row.id === ID.toolkit.bagruRepeat)).toMatchObject({ layout: "brick", output_item_id: null });
    expect(t.items.length).toBe(before);
    expect(result.value.outputSrc).toBeNull();
  });

  it("replaces the repeat's tile on each save instead of piling tiles up", async () => {
    const first = await actions.saveRepeat(form(meta()));
    if (!first.ok) throw new Error(first.error);
    const repeatId = first.value.repeatId;
    const oldTile = first.value.outputItemId!;
    const itemsBefore = (await db.readTables()).items.length;
    const second = await actions.saveRepeat(form(meta({ repeatId, tileWidthCm: 32, tileHeightCm: 32 })));
    if (!second.ok) throw new Error(second.error);
    const t = await db.readTables();
    expect(second.value.outputItemId).not.toBe(oldTile);
    expect(t.repeats.find((row) => row.id === repeatId)?.output_item_id).toBe(second.value.outputItemId);
    // The old tile is gone: its row, its place in the stage and its file.
    expect(t.items.length).toBe(itemsBefore);
    expect(t.items.some((item) => item.id === oldTile)).toBe(false);
    expect(t.project_items.some((link) => link.item_id === oldTile)).toBe(false);
    expect(t.project_items.filter((link) => link.item_id === second.value.outputItemId)).toHaveLength(1);
    expect(await uploads()).not.toContain(`${oldTile}.png`);
    expect(await uploads()).toContain(`${second.value.outputItemId}.png`);
  });

  it("drops the old tile as the output when a save sends none, so no stale tile is printed", async () => {
    const first = await actions.saveRepeat(form(meta()));
    if (!first.ok) throw new Error(first.error);
    const oldTile = first.value.outputItemId!;
    // The tile was over 15 MB at 600 DPI: the settings are saved without it.
    const second = await actions.saveRepeat(form(meta({ repeatId: first.value.repeatId, dpi: 600 }), null));
    if (!second.ok) throw new Error(second.error);
    expect(second.value).toEqual({ repeatId: first.value.repeatId, outputItemId: null, outputSrc: null });
    const t = await db.readTables();
    expect(t.repeats.find((row) => row.id === first.value.repeatId)).toMatchObject({ dpi: 600, output_item_id: null });
    expect(t.items.some((item) => item.id === oldTile)).toBe(false);
    expect(await uploads()).not.toContain(`${oldTile}.png`);
  });

  it("keeps an old tile that a colorway uses, or that the student tagged", async () => {
    const first = await actions.saveRepeat(form(meta()));
    if (!first.ok) throw new Error(first.error);
    const usedTile = first.value.outputItemId!;
    await db.writeTables((t) => {
      const owner = t.profiles.find((profile) => profile.id === ID.aditi)!;
      createColorway(t, owner, { project_id: ID.project.monsoon, source_item_id: usedTile, palette: [{ name: "Indigo", hex: "#2E3A87" }] }, editContext());
    });
    const second = await actions.saveRepeat(form(meta({ repeatId: first.value.repeatId })));
    if (!second.ok) throw new Error(second.error);
    const taggedTile = second.value.outputItemId!;
    await db.writeTables((t) => {
      const owner = t.profiles.find((profile) => profile.id === ID.aditi)!;
      tagItem(t, owner, taggedTile, "Someday");
    });
    const third = await actions.saveRepeat(form(meta({ repeatId: first.value.repeatId })));
    if (!third.ok) throw new Error(third.error);
    const t = await db.readTables();
    expect(t.items.some((item) => item.id === usedTile)).toBe(true);
    expect(t.items.some((item) => item.id === taggedTile)).toBe(true);
    expect(await uploads()).toEqual(expect.arrayContaining([`${usedTile}.png`, `${taggedTile}.png`]));
    expect(t.repeats.find((row) => row.id === first.value.repeatId)?.output_item_id).toBe(third.value.outputItemId);
  });

  it("refuses a tile that is not a PNG, and malformed input", async () => {
    const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])], "tile.png", { type: "image/png" });
    expect(await actions.saveRepeat(form(meta(), jpeg))).toEqual(INVALID);
    expect(await actions.saveRepeat(form(meta({ layout: "diagonal" })))).toEqual(INVALID);
    expect(await actions.saveRepeat(form(meta({ settings: { scale: 100, rotation: 0, spacing: 0, background: "red" } })))).toEqual(INVALID);
    const bare = new FormData();
    bare.set("meta", "{not json");
    expect(await actions.saveRepeat(bare)).toEqual(INVALID);
  });

  it("keeps nothing when the repeat is refused: the uploaded tile is removed", async () => {
    const files = await uploads();
    const items = (await db.readTables()).items.length;
    // A custom repeat with both a drop and a step: the engine's own sentence.
    const both = await actions.saveRepeat(form(meta({ layout: "custom", offsetXPct: 20, offsetYPct: 30 })));
    expect(both).toEqual({ ok: false, error: "Use a drop or a step, not both. Set one of them to 0%." });
    // Saving a repeat under another project never moves it.
    const moved = await actions.saveRepeat(form(meta({ repeatId: ID.toolkit.bagruRepeat, projectId: "00000000-0000-4000-8000-000000000205" })));
    expect(moved).toEqual({ ok: false, error: "That repeat belongs to another project. Open it from there." });
    // Kabir's project is not Aditi's.
    const theirs = await actions.saveRepeat(form(meta({ projectId: "00000000-0000-4000-8000-000000000207", stage: null })));
    expect(theirs.ok).toBe(false);
    expect(await uploads()).toEqual(files);
    expect((await db.readTables()).items.length).toBe(items);
  });
});
