import { beforeEach, describe, expect, it } from "vitest";
import { studentOf } from "../data/studio";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import type { Item, Profile } from "../types";
import { projectPhotos } from "./photos";

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let projectId: string;

function photo(id: string, owner: Profile, storagePath: string | null, title: string | null = null): Item {
  return {
    id,
    owner_id: owner.id,
    kind: "image",
    title,
    alt_text: null,
    note: null,
    storage_path: storagePath,
    cutout_path: null,
    url: null,
    credit: null,
    licence: null,
    source_ref: null,
    source: "upload",
    source_label: null,
    palette: [],
    tags: [],
    width: 1200,
    height: 1600,
    canvas_x: null,
    canvas_y: null,
    canvas_rotation: null,
    created_at: "2026-10-02T10:00:00.000Z",
  };
}

function link(itemId: string, stage: string | null, position = 1) {
  t.project_items.push({ project_id: projectId, item_id: itemId, stage, position });
}

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
  const project = t.projects.find((candidate) => candidate.owner_id === aditi.id && candidate.status === "active");
  if (!project) throw new Error("The seed has no active project for Aditi");
  projectId = project.id;
});

describe("projectPhotos", () => {
  it("has none for the seed, whose pictures have no files", () => {
    expect(projectPhotos(t, aditi, projectId)).toEqual([]);
  });

  it("lists stored photos, the final looks first and the references last", () => {
    t.items.push(
      photo("ref", aditi, `${aditi.id}/ref.jpg`, "Market"),
      photo("final", aditi, `${aditi.id}/final.jpg`, "Look one"),
      photo("mood", aditi, `${aditi.id}/mood.png`),
    );
    const moodKey = t.project_stages.find((stage) => stage.project_id === projectId && stage.stage !== "final")!.stage;
    link("ref", null);
    link("mood", moodKey);
    link("final", "final");
    const photos = projectPhotos(t, aditi, projectId);
    expect(photos.map((entry) => entry.id)).toEqual(["final", "mood", "ref"]);
    expect(photos[0]).toEqual({
      id: "final",
      src: `/api/files/${aditi.id}/final.jpg`,
      label: "Look one",
      width: 1200,
      height: 1600,
    });
    expect(photos[1].label).toBe("Project photo");
  });

  it("names a photo by its alt text first", () => {
    const described = photo("described", aditi, `${aditi.id}/described.jpg`, "Look one");
    described.alt_text = "A khadi dress on a form";
    t.items.push(described);
    link("described", "final");
    expect(projectPhotos(t, aditi, projectId)[0].label).toBe("A khadi dress on a form");
  });

  it("lists a photo once, and skips pictures without a file", () => {
    t.items.push(photo("twice", aditi, `${aditi.id}/twice.jpg`), photo("none", aditi, null));
    link("twice", null);
    link("twice", "final");
    link("none", "final", 2);
    expect(projectPhotos(t, aditi, projectId).map((entry) => entry.id)).toEqual(["twice"]);
  });

  it("shows nothing of another student's project", () => {
    t.items.push(photo("final", aditi, `${aditi.id}/final.jpg`));
    link("final", "final");
    expect(projectPhotos(t, kabir, projectId)).toEqual([]);
  });
});
