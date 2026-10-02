import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { SHOWCASE_ID } from "../mock/showcase";
import { filterSamples, NO_FILTER, sampleContext, sampleTitle } from "../samples";
import { buildSeed } from "../store/seed";
import { studentOf } from "./studio";
import { sampleLogView, sampleProjects, samplePhotoView } from "./samples";

// The Sample Log's reads on the seed: Aditi's two samples newest first with the kora photo,
// the projects and stages a sample can link to, and nothing of anyone else's.

const T = ID.toolkit;

describe("sampleLogView", () => {
  it("lists Aditi's samples newest first, with the photos they show", () => {
    const t = buildSeed();
    const view = sampleLogView(t, studentOf(t, "aditirao"));
    expect(view.samples.map((sample) => sample.id)).toEqual([T.koraSample, T.madderSample]);
    expect(view.photoItems.map((item) => item.id)).toEqual([ID.item.koraSwatch]);
    expect(view.photos[ID.item.koraSwatch]).toMatchObject({
      id: ID.item.koraSwatch,
      src: null,
      color: "#D2B48C",
    });
    // The engine titles them from the photo, else from the technique and fibre.
    expect(view.samples.map((sample) => sampleTitle(sample, view.photoItems))).toEqual([
      "Woven kora cotton",
      "Block print on cotton khadi",
    ]);
    expect(view.clusters.length).toBeGreaterThan(0);
  });

  it("gives the projects and stages a sample can belong to, the sampling stage for new ones", () => {
    const t = buildSeed();
    const projects = sampleProjects(t, studentOf(t, "aditirao"));
    const monsoon = projects.find((project) => project.id === ID.project.monsoon)!;
    expect(monsoon).toMatchObject({
      title: "Monsoon, reworked in khadi",
      active: true,
      sampleStage: "sampling",
    });
    expect(monsoon.stages.find((stage) => stage.key === "sampling")?.label).toBeTruthy();
    expect(monsoon.stages.map((stage) => stage.key)).toContain("develop");
    // Active projects come before archived ones.
    const firstArchived = projects.findIndex((project) => !project.active);
    expect(firstArchived === -1 || projects.slice(firstArchived).every((project) => !project.active)).toBe(true);
    const sampleStage = monsoon.stages.find((stage) => stage.key === "sampling")!;
    expect(sampleContext(monsoon, sampleStage.label)).toBe(`Monsoon, reworked in khadi  |  ${sampleStage.label} stage`);
  });

  it("filters through the engine with the photos it passes", () => {
    const t = buildSeed();
    const view = sampleLogView(t, studentOf(t, "aditirao"));
    const kora = view.clusters.find((cluster) => cluster.names.includes("Kora"))!;
    expect(filterSamples(view.samples, { ...NO_FILTER, colors: [kora] }, view.photoItems).map((sample) => sample.id)).toEqual([
      T.koraSample,
    ]);
    expect(
      filterSamples(view.samples, { ...NO_FILTER, techniques: ["block_print"] }, view.photoItems).map((sample) => sample.id),
    ).toEqual([T.madderSample]);
  });

  it("shows Kabir only his own, and offers his pictures and projects", () => {
    const t = buildSeed();
    const view = sampleLogView(t, studentOf(t, "kabirmenon"));
    expect(view.samples).toEqual([]);
    expect(view.photoItems).toEqual([]);
    expect(view.clusters).toEqual([]);
    expect(view.projects[0].id).toBe(SHOWCASE_ID.project.kabirIndigo);
    // A fashion project's stages offer no Sample Log stage.
    expect(view.projects[0].sampleStage).toBeNull();
    const kabirId = studentOf(t, "kabirmenon").id;
    const owners = new Set(view.pictures.map((picture) => t.items.find((item) => item.id === picture.id)?.owner_id));
    expect([...owners]).toEqual([kabirId]);
  });

  it("describes a stored photo by its file", () => {
    const t = buildSeed();
    const item = {
      ...t.items.find((candidate) => candidate.id === ID.item.koraSwatch)!,
      storage_path: "a/b.png",
      alt_text: "Kora twill, close up",
    };
    expect(samplePhotoView(item)).toMatchObject({
      src: "/api/files/a/b.png",
      alt: "Kora twill, close up",
    });
    expect(samplePhotoView({ ...item, palette: [] }).color).toBe("#E6E8E1");
  });
});
