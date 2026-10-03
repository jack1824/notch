import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { createProject, editContext } from "../store/edits";
import { buildSeed } from "../store/seed";
import { coverSupporting, projectPdfView, publicProjectPdfView, techPackPdfView } from "./pdf";
import type { PictureView } from "./public";
import { generatorView, studentOf } from "./studio";

// The builders run on the seed, so nothing here reads or writes the store on disk.
const t = buildSeed();
const aditi = studentOf(t, "aditirao");
const kabir = studentOf(t, "kabirmenon");

describe("projectPdfView", () => {
  it("gives Monsoon's chapters as the public page builds them, with its owner and slug", () => {
    const view = projectPdfView(t, aditi, ID.project.monsoon);
    expect(view?.project).toMatchObject({ slug: "monsoon-reworked-in-khadi", template: "editorial" });
    expect(view?.owner).toEqual({ fullName: "Aditi Rao", discipline: "Textile design", year: "Final year", city: "Chennai" });
    expect(view?.chapters).toHaveLength(8);
    expect(view?.chapters.find((chapter) => chapter.palette)?.palette?.map((color) => color.hex)).toEqual([
      "#8E3328",
      "#B7793F",
      "#6F7479",
      "#E6DCC8",
    ]);
    // The cover is the generator's preview page: its kicker and paragraph, the final look's
    // color with the dress flat, and the mood board's two pictures.
    const preview = generatorView(t, aditi, ID.project.monsoon)!;
    expect(view?.cover.kicker).toBe("Graduation collection");
    expect(view?.cover.kicker).toBe(preview.kicker);
    expect(view?.cover.body).toBe(preview.body);
    expect(view?.cover.body).toMatch(/^The palette came from laterite walls/);
    expect(view?.cover.hero).toMatchObject({ id: preview.hero?.id, color: "#8E3328", garment: null, src: null });
    expect(view?.cover.supporting.map((picture) => picture.color)).toEqual(["#B7793F", "#6F7479"]);
  });

  it("includes the student's unpublished projects", () => {
    const kolam = projectPdfView(t, aditi, ID.project.kolam);
    expect(kolam?.project.title).toBe("Kolam, knitted");
    expect(kolam?.chapters.length).toBeGreaterThan(0);
  });

  it("never gives another student's project", () => {
    expect(projectPdfView(t, aditi, SHOWCASE_ID.project.kabirIndigo)).toBeNull();
    expect(projectPdfView(t, kabir, ID.project.monsoon)).toBeNull();
    expect(projectPdfView(t, aditi, "not-a-project")).toBeNull();
    expect(projectPdfView(t, kabir, SHOWCASE_ID.project.kabirIndigo)?.owner.discipline).toBe("Fashion design");
  });

  it("covers a new project with its color, the preview's flat and its palette when it has no pictures", () => {
    const tables = buildSeed();
    const project = createProject(tables, aditi, { title: "Test PDF without pictures", color: "#2F3B2C" }, editContext());
    const view = projectPdfView(tables, aditi, project.id);
    expect(view?.chapters).toEqual([]);
    expect(view?.cover.hero).toMatchObject({ src: null, color: "#2F3B2C", garment: null });
    expect(view?.cover.kicker).toBe(generatorView(tables, aditi, project.id)?.kicker);
    expect(view?.cover.supporting.every((picture) => picture.src === null && picture.color !== "#2F3B2C")).toBe(true);
  });

  it("covers a project the generator does not list (not active) by the same rules", () => {
    const tables = buildSeed();
    const monsoon = tables.projects.find((project) => project.id === ID.project.monsoon)!;
    const active = projectPdfView(tables, aditi, ID.project.monsoon)!;
    monsoon.status = "archived";
    const archived = projectPdfView(tables, aditi, ID.project.monsoon)!;
    const shape = (view: typeof active) => ({
      kicker: view.cover.kicker,
      body: view.cover.body,
      hero: [view.cover.hero.id, view.cover.hero.color, view.cover.hero.garment],
      supporting: view.cover.supporting.map((picture) => [picture.id, picture.color, picture.src]),
    });
    expect(archived.project.id).toBe(ID.project.monsoon);
    expect(shape(archived)).toEqual(shape(active));
  });
});

describe("publicProjectPdfView", () => {
  it("gives a published project's chapters as its page shows them, with no picture credits", () => {
    const view = publicProjectPdfView(t, "aditirao", "monsoon-reworked-in-khadi")!;
    const own = projectPdfView(t, aditi, ID.project.monsoon)!;
    expect(view.project).toEqual(own.project);
    expect(view.owner).toEqual(own.owner);
    expect(JSON.stringify(view)).not.toContain('"credit"');
    expect(JSON.stringify(own)).toContain('"credit"');
    const strip = (pictures: PictureView[]) => pictures.map((picture) => ({ ...picture, credit: undefined, src: null }));
    expect(view.chapters.map((chapter) => ({ ...chapter, pictures: strip(chapter.pictures) }))).toEqual(
      own.chapters.map((chapter) => ({ ...chapter, pictures: strip(chapter.pictures) })),
    );
    expect(view.cover.kicker).toBe("Graduation collection");
  });

  it("is null for an unpublished project, another student's slug or an unknown student", () => {
    expect(publicProjectPdfView(t, "aditirao", "kolam-knitted")).toBeNull();
    expect(publicProjectPdfView(t, "kabirmenon", "monsoon-reworked-in-khadi")).toBeNull();
    expect(publicProjectPdfView(t, "nobody", "monsoon-reworked-in-khadi")).toBeNull();
  });

  it("follows the project's saved template", () => {
    const tables = buildSeed();
    tables.projects.find((project) => project.id === ID.project.monsoon)!.template = "craft";
    expect(publicProjectPdfView(tables, "aditirao", "monsoon-reworked-in-khadi")?.project.template).toBe("craft");
  });
});

describe("coverSupporting", () => {
  const tile = (id: string, color: `#${string}`, src: string | null = null): PictureView => ({
    id,
    src,
    color,
    garment: null,
    alt: null,
    width: 1000,
    height: 1000,
  });
  const palette = [
    { name: "Laterite", hex: "#8E3328" as const },
    { name: "Turmeric", hex: "#B7793F" as const },
    { name: "Monsoon grey", hex: "#6F7479" as const },
  ];

  it("takes the mood board's first two pictures", () => {
    const mood = [tile("a", "#111111", "/a.jpg"), tile("b", "#222222", "/b.jpg"), tile("c", "#333333")];
    expect(coverSupporting(mood, palette, "#8E3328").map((picture) => picture.id)).toEqual(["a", "b"]);
  });

  it("never repeats a color tile's color, and fills in with palette colors the hero does not show", () => {
    const mood = [tile("a", "#B7793F"), tile("b", "#B7793F")];
    expect(coverSupporting(mood, palette, "#8E3328").map((picture) => picture.color)).toEqual(["#B7793F", "#6F7479"]);
    expect(coverSupporting([], palette, "#8E3328").map((picture) => picture.color)).toEqual(["#B7793F", "#6F7479"]);
    expect(coverSupporting([], [], "#8E3328")).toEqual([]);
  });
});

describe("techPackPdfView", () => {
  it("gives the saved pack with the project's slug and garment", () => {
    const view = techPackPdfView(t, aditi, ID.project.monsoon);
    expect(view?.project).toMatchObject({ slug: "monsoon-reworked-in-khadi", garment: "dress" });
    expect(view?.techPack?.look_name).toBe("Look 3, the rain dress");
    expect(view?.owner).toEqual({ fullName: "Aditi Rao", discipline: "Textile design" });
  });

  it("is null for another student's project, and has no pack for a project without one", () => {
    expect(techPackPdfView(t, kabir, ID.project.monsoon)).toBeNull();
    expect(techPackPdfView(t, kabir, SHOWCASE_ID.project.kabirIndigo)?.techPack).toBeNull();
  });
});
