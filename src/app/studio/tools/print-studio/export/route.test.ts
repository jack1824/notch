import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ID } from "@/lib/mock";
import type { PreflightCheck } from "@/lib/preflight/types";

// Print Studio's export route and the send action: an export is stored with its print check
// as a print_exports row, refused while the check has an error or when another site posts
// it; a send records the partner (a placeholder as none). Run on a store in a temporary
// folder, as the default student (Aditi).

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let dir: string;
let route: typeof import("./route");
let sends: typeof import("../actions");
let db: typeof import("@/lib/store/db");

function png(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

const PASS: PreflightCheck = { id: "page_size", status: "pass", title: "Page size", message: "A3 landscape, matches the preset.", detail: {} };
const ERROR: PreflightCheck = { id: "fonts", status: "error", title: "Fonts", message: "Not embedded.", detail: {} };

function post(meta: unknown, file: Blob = new Blob([png(4961, 3508)], { type: "image/png" }), headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) {
  const form = new FormData();
  form.set("file", new File([file], "board.png", { type: file.type }));
  form.set("meta", JSON.stringify(meta));
  return route.POST(new Request("http://localhost:3000/studio/tools/print-studio/export", { method: "POST", body: form, headers }));
}

const BOARD = { projectId: ID.project.monsoon, preset: "a3_jury_board", sourceItemId: ID.item.ajrakh, preflight: [PASS] };

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-print-export-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  route = await import("./route");
  sends = await import("../actions");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("POST /studio/tools/print-studio/export", () => {
  it("stores the file and its print check as an export", async () => {
    const response = await post(BOARD);
    expect(response.status).toBe(200);
    const answer = await response.json();
    expect(answer.ok).toBe(true);
    const row = (await db.readTables()).print_exports.find((candidate) => candidate.id === answer.value.id)!;
    expect(row).toMatchObject({ preset: "a3_jury_board", project_id: ID.project.monsoon, source_item_id: ID.item.ajrakh, partner_id: null, sent_at: null });
    expect(row.storage_path).toBe(`${ID.aditi}/${row.id}.png`);
    expect(answer.value.href).toBe(`/api/files/${ID.aditi}/${row.id}.png`);
  });

  it("refuses an export whose check has an error, and keeps no file", async () => {
    const before = await readdir(path.join(dir, "uploads", ID.aditi));
    const response = await post({ ...BOARD, preflight: [PASS, ERROR] });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ ok: false, error: "Fix the errors in the print check before you export." });
    expect(await readdir(path.join(dir, "uploads", ID.aditi))).toEqual(before);
  });

  it("refuses a post from another site, an unknown preset and a file that is not an export type", async () => {
    expect((await post(BOARD, undefined, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post(BOARD, undefined, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await post({ ...BOARD, preset: "poster" })).status).toBe(400);
    const text = await post(BOARD, new Blob(["hello"], { type: "text/plain" }));
    expect(await text.json()).toEqual({ ok: false, error: "Export it as PNG, JPEG, PDF or TIFF." });
  });

  it("records each send, a placeholder partner as none", async () => {
    const made = await (await post(BOARD)).json();
    const first = await sends.recordPrintSend({ exportId: made.value.id, partnerId: "placeholder-paper-1" });
    if (!first.ok) throw new Error(first.error);
    const t = await db.readTables();
    expect(t.print_exports.find((row) => row.id === made.value.id)).toMatchObject({ partner_id: null, sent_at: first.value.sentAt });
    const again = await sends.recordPrintSend({ exportId: made.value.id, partnerId: null });
    if (!again.ok) throw new Error(again.error);
    expect(again.value.id).not.toBe(made.value.id);
    expect(await sends.recordPrintSend({ exportId: made.value.id, partnerId: "a real-looking shop" })).toEqual({
      ok: false,
      error: "That print partner is not on the list.",
    });
    expect(await sends.recordPrintSend({ exportId: 42 as unknown as string, partnerId: null })).toEqual({
      ok: false,
      error: "Something in that send was not valid.",
    });
  });
});
