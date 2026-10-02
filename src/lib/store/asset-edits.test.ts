import { beforeEach, describe, expect, it } from "vitest";
import { studentOf, workbenchProjectView } from "../data/studio";
import type { AssetSettings, Profile } from "../types";
import { addGeneratedAsset, cleanAssetSettings } from "./asset-edits";
import { EditError, type EditContext } from "./edits";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// The motion ad's save on a fresh copy of the seed, read back through the Workbench's own
// builder, where "Made from this project" lists it.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
const ctx: EditContext = { now: "2026-10-02T10:00:00.000Z", newId: () => "unused" };

const SETTINGS: AssetSettings = {
  camera: "orbit",
  depth_strength: 60,
  text: "Monsoon",
  length_s: 10,
  format: "reel",
  credit: true,
};

function aditiProject(): string {
  const project = t.projects.find((candidate) => candidate.owner_id === aditi.id && candidate.status === "active");
  if (!project) throw new Error("The seed has no active project for Aditi");
  return project.id;
}

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

describe("addGeneratedAsset", () => {
  it("adds a ready motion ad to the student's project", () => {
    const projectId = aditiProject();
    const before = t.generated_assets.length;
    const asset = addGeneratedAsset(
      t,
      aditi,
      { id: "ad-1", projectId, kind: "motion_ad", storagePath: `${aditi.id}/ad-1.mp4`, settings: SETTINGS },
      ctx,
    );
    expect(asset).toEqual({
      id: "ad-1",
      owner_id: aditi.id,
      project_id: projectId,
      kind: "motion_ad",
      status: "ready",
      storage_path: `${aditi.id}/ad-1.mp4`,
      settings: SETTINGS,
      created_at: ctx.now,
    });
    expect(t.generated_assets).toHaveLength(before + 1);
    expect(t.projects.find((project) => project.id === projectId)?.updated_at).toBe(ctx.now);
  });

  it("shows on the Workbench under Made from this project", () => {
    const projectId = aditiProject();
    const listed = () => workbenchProjectView(t, aditi, projectId)?.madeFrom.filter((made) => made.status === "Ready") ?? [];
    const before = listed().length;
    addGeneratedAsset(
      t,
      aditi,
      { id: "ad-2", projectId, kind: "motion_ad", storagePath: `${aditi.id}/ad-2.webm`, settings: SETTINGS },
      ctx,
    );
    const after = listed();
    expect(after).toHaveLength(before + 1);
    expect(after.find((made) => made.id === "ad-2")).toMatchObject({ label: "Motion ad", status: "Ready" });
  });

  it("refuses another student's project", () => {
    expect(() =>
      addGeneratedAsset(
        t,
        kabir,
        { id: "ad-3", projectId: aditiProject(), kind: "motion_ad", storagePath: `${kabir.id}/ad-3.mp4`, settings: SETTINGS },
        ctx,
      ),
    ).toThrow(EditError);
  });

  it("refuses a file outside the student's folder or named for another asset", () => {
    const projectId = aditiProject();
    expect(() =>
      addGeneratedAsset(t, aditi, { id: "ad-4", projectId, kind: "motion_ad", storagePath: `${kabir.id}/ad-4.mp4`, settings: SETTINGS }, ctx),
    ).toThrow(EditError);
    expect(() =>
      addGeneratedAsset(t, aditi, { id: "ad-4", projectId, kind: "motion_ad", storagePath: `${aditi.id}/other.mp4`, settings: SETTINGS }, ctx),
    ).toThrow(EditError);
  });

  it("refuses an id already used", () => {
    const projectId = aditiProject();
    const input = { id: "ad-5", projectId, kind: "motion_ad" as const, storagePath: `${aditi.id}/ad-5.mp4`, settings: SETTINGS };
    addGeneratedAsset(t, aditi, input, ctx);
    expect(() => addGeneratedAsset(t, aditi, input, ctx)).toThrow(EditError);
  });
});

describe("cleanAssetSettings", () => {
  it("keeps the known settings within their values", () => {
    expect(
      cleanAssetSettings({
        camera: "drift",
        depth_strength: 140.6,
        text: "  Monsoon   reworked in khadi, with a very long ending  ",
        length_s: 15,
        format: "square",
        credit: false,
      }),
    ).toEqual({
      camera: "drift",
      depth_strength: 100,
      text: "Monsoon reworked in khadi, with a very l",
      length_s: 15,
      format: "square",
      credit: false,
    });
  });

  it("drops what the table does not know", () => {
    const loose = { camera: "spin", length_s: 12, format: "landscape", extra: 1 } as unknown as AssetSettings;
    expect(cleanAssetSettings(loose)).toEqual({});
  });
});
