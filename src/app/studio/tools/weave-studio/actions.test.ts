import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { draftOf } from "@/components/studio/toolkit/weave/model";
import { presetDraft } from "@/lib/weave";

// The weave draft actions: public endpoints, so the input's shape is checked before the store
// sees it, and the edits refuse what the engine refuses (draftProblems), with its sentences.
// Run on a store in a temporary folder as the default student (Aditi; no request, no cookie).

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const INVALID_DRAFT = { ok: false, error: "Something in that draft was not valid." };
const KORA = "00000000-0000-4000-8000-000000000205";
const INDIGO = "00000000-0000-4000-8000-000000000207";

let dir: string;
let weave: typeof import("./actions");
let db: typeof import("@/lib/store/db");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-weave-actions-"));
  // db.ts reads NOTCH_DATA_DIR when it loads, so the modules load after it is set.
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  weave = await import("./actions");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

describe("weave draft actions", () => {
  const draft = () => draftOf({ ...presetDraft("twill22") });

  it("saves a new draft on the project, then saves it again", async () => {
    const created = await weave.saveWeaveDraft({ draftId: null, projectId: KORA, name: "Test twill", draft: draft() });
    if (!created.ok) throw new Error(created.error);
    expect(created.value.href).toBe(`/studio/tools/weave-studio?project=${KORA}&draft=${created.value.id}`);
    const updated = await weave.saveWeaveDraft({
      draftId: created.value.id,
      projectId: KORA,
      name: "Test twill, wider",
      draft: { ...draft(), epi: 44 },
    });
    if (!updated.ok) throw new Error(updated.error);
    const row = (await db.readTables()).weave_drafts.find((candidate) => candidate.id === created.value.id);
    expect(row).toMatchObject({ name: "Test twill, wider", epi: 44, project_id: KORA });
  });

  it("answers with the engine's sentence for a draft past the limits", async () => {
    expect(
      await weave.saveWeaveDraft({ draftId: null, projectId: KORA, name: "Test", draft: { ...draft(), shafts: 12 } }),
    ).toEqual({
      ok: false,
      error: "Use 2 to 8 shafts.",
    });
    expect(
      await weave.saveWeaveDraft({
        draftId: null,
        projectId: KORA,
        name: "Test",
        draft: { ...draft(), threading: "x" } as never,
      }),
    ).toEqual(INVALID_DRAFT);
    expect(
      await weave.saveWeaveDraft({ draftId: null, projectId: INDIGO, name: "Test", draft: draft() }),
    ).toMatchObject({ ok: false });
  });

  it("deletes a draft and answers with the studio on its project", async () => {
    const created = await weave.saveWeaveDraft({
      draftId: null,
      projectId: KORA,
      name: "Test to delete",
      draft: draft(),
    });
    if (!created.ok) throw new Error(created.error);
    expect(await weave.removeWeaveDraft(created.value.id)).toEqual({
      ok: true,
      value: { href: `/studio/tools/weave-studio?project=${KORA}&draft=new` },
    });
    expect(await weave.removeWeaveDraft(created.value.id)).toEqual({
      ok: false,
      error: "That weave draft is not in your Studio.",
    });
    expect(await weave.removeWeaveDraft("")).toEqual(INVALID_DRAFT);
  });
});
