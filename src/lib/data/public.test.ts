import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { editItemDetails } from "../store/edits";
import { DABU_WRITTEN } from "../crafts/fixtures";
import { buildSeed } from "../store/seed";
import { chaptersOf, creditOf, portfolioPictureItems, portfolioView, previewProjectPageView, projectPageView, showcaseView } from "./public";
import { studentOf } from "./studio";

// The builders run on the seed, so nothing here reads or writes the store on disk.
const t = buildSeed();

describe("portfolioView", () => {
  it("lists a student's published projects in portfolio order", () => {
    const portfolio = portfolioView(t, "aditirao");
    expect(portfolio?.profile.full_name).toBe("Aditi Rao");
    expect(portfolio?.projects.map((project) => project.title)).toEqual([
      "Monsoon, reworked in khadi",
      "Chettinad tiles, a print study",
      "Kora cotton, woven",
      "Leaf, a natural dye archive",
    ]);
  });

  it("never shows unpublished projects and returns null for unknown students", () => {
    const portfolio = portfolioView(t, "aditirao");
    expect(portfolio?.projects.some((project) => project.title === "Kolam, knitted")).toBe(false);
    expect(portfolioView(t, "nobody")).toBeNull();
  });
});

describe("projectPageView", () => {
  it("builds Monsoon's eight Textile Design chapters, mood board palette and tech pack excerpt", () => {
    const page = projectPageView(t, "aditirao", "monsoon-reworked-in-khadi");
    // Monsoon is on the Textile Design template (docs/BRANCH_AI_PLAN.md §3).
    expect(page?.chapters.map((chapter) => `${chapter.number} ${chapter.label}`)).toEqual([
      "01 Brief",
      "02 Research and craft study",
      "03 Mood and color",
      "04 Motif development",
      "05 Repeats, colorways and weaves",
      "06 Sampling",
      "07 Application",
      "08 Final collection",
    ]);
    // The palette shows on the template's mood board stage, whatever its key.
    const moodboard = page?.chapters.find((chapter) => chapter.stage === "mood");
    expect(moodboard?.title).toBe("Wet earth, rust and the first grey sky");
    expect(moodboard?.palette?.map((color) => color.name)).toEqual([
      "Madder red",
      "Laterite",
      "Monsoon grey",
      "Raw khadi",
    ]);
    expect(page?.chapters.filter((chapter) => chapter.palette)).toHaveLength(1);
    // The six mood board tiles of Portfolio.dc.html:73-78, in order.
    expect(moodboard?.pictures.map((picture) => picture.color)).toEqual([
      "#B7793F",
      "#6F7479",
      "#E6DCC8",
      "#3B3F43",
      "#8E3328",
      "#D2B48C",
    ]);
    // The excerpt sits in the stage whose tools include the tech pack builder: Application.
    const excerpt = page?.chapters.find((chapter) => chapter.stage === "application")?.techPack;
    expect(page?.chapters.filter((chapter) => chapter.techPack)).toHaveLength(1);
    expect(excerpt?.lookName).toBe("Look 3, the rain dress");
    expect(excerpt?.sizes).toEqual(["S", "M"]);
    expect(excerpt?.rows.map((row) => `${row.code} ${row.name} ${row.values.join("/")}`)).toEqual([
      "A Bust 88/93",
      "B Waist 72/77",
      "C CB length 104/105",
      "D Sleeve length 24/25",
    ]);
    expect(page?.project.verified).toBe(true);
    // A seed picture without a file is a plain tile in its first color: no drawn garment.
    expect(page?.project.hero).toMatchObject({ color: "#8E3328", garment: null, src: null });
    expect(page?.moreWork.map((card) => card.title)).toEqual([
      "Chettinad tiles, a print study",
      "Kora cotton, woven",
      "Leaf, a natural dye archive",
    ]);
  });

  it("keeps the brief apart from the description and names the hero only once", () => {
    for (const [username, slug] of [
      ["aditirao", "monsoon-reworked-in-khadi"],
      ["aditirao", "kora-cotton-woven"],
      ["rheadsouza", "moss-a-tailoring-study"],
    ]) {
      const page = projectPageView(t, username, slug);
      const brief = page?.chapters.find((chapter) => chapter.stage === "brief");
      expect(brief?.body).toBeTruthy();
      expect(brief?.body).not.toBe(page?.project.description);
      // The title sits beside the hero, so the hero is decorative; the final look names it.
      expect(page?.project.hero.alt).toBeNull();
      const final = page?.chapters.find((chapter) => chapter.stage === "final");
      expect(final?.pictures[0]?.alt).toBeTruthy();
      expect(final?.pictures[0]?.alt).not.toBe("Final garment");
    }
  });

  it("names a picture by its description, then its title, and leaves the rest decorative", () => {
    const tables = buildSeed();
    const mood = () =>
      projectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")?.chapters.find((chapter) => chapter.stage === "mood");
    const alt = (id: string) => mood()?.pictures.find((picture) => picture.id === id)?.alt;
    expect(alt(ID.item.sketchbookScan)).toBe("Pencil sketch of look 3, an A-line khadi dress");
    expect(alt(ID.item.lateriteWall)).toBe("Laterite wall after rain");
    expect(alt(ID.item.ajrakh)).toBeNull();
    editItemDetails(tables, studentOf(tables, "aditirao"), ID.item.lateriteWall, { alt_text: "A wet laterite wall" });
    expect(alt(ID.item.lateriteWall)).toBe("A wet laterite wall");
  });

  it("carries a credit for pictures saved from others, and none for the student's own", () => {
    const pictures = projectPageView(t, "aditirao", "monsoon-reworked-in-khadi")?.chapters.flatMap((chapter) => chapter.pictures) ?? [];
    const credit = (id: string) => pictures.find((picture) => picture.id === id)?.credit;
    expect(credit(ID.item.ajrakh)).toEqual({ label: "Pinterest, Ajrakh board", href: null });
    expect(credit(ID.item.monsoonSky)).toEqual({ label: "Website, monsoon sky", href: null });
    expect(credit(ID.item.sketchbookScan)).toBeNull();
    expect(credit(ID.item.instagramShare)).toBeNull();
    expect(creditOf({ source: "instagram", source_label: "@block_and_print", url: "https://www.instagram.com/p/X/" })).toEqual({
      label: "Instagram, @block_and_print",
      href: "https://www.instagram.com/p/X/",
    });
    expect(creditOf({ source: "share_sheet", source_label: null, url: "https://www.vogue.com/a" })).toEqual({
      label: "Share sheet",
      href: "https://www.vogue.com/a",
    });
    expect(creditOf({ source: "web", source_label: "x", url: "javascript:alert(1)" })?.href).toBeNull();
  });

  it("shows only chapters with content", () => {
    const page = projectPageView(t, "aditirao", "kora-cotton-woven");
    expect(page?.chapters.map((chapter) => chapter.stage)).toEqual(["brief", "final"]);
  });

  it("returns null for unpublished projects and unknown slugs", () => {
    expect(projectPageView(t, "aditirao", "kolam-knitted")).toBeNull();
    expect(projectPageView(t, "aditirao", "nope")).toBeNull();
    expect(projectPageView(t, "nobody", "monsoon-reworked-in-khadi")).toBeNull();
  });
});

describe("showcaseView", () => {
  it("gives the published projects asked for, in that order, with their students", () => {
    const entries = showcaseView(t, [ID.project.monsoon, SHOWCASE_ID.project.kabirIndigo, ID.project.kolam, SHOWCASE_ID.project.meeraKolam, SHOWCASE_ID.project.rheaMoss]);
    expect(entries.map(({ card }) => `${card.title} / ${card.owner.fullName}`)).toEqual([
      "Monsoon, reworked in khadi / Aditi Rao",
      "Indigo workwear, zero waste / Kabir Menon",
      "Kolam, knitted / Meera Iyer",
      "Moss, a tailoring study / Rhea D'Souza",
    ]);
    // Pictures never carry a drawn garment: a seed project without a photo is a plain tile.
    expect(entries.map(({ card }) => card.hero.garment)).toEqual([null, null, null, null]);
  });
});

describe("round 3: files, preview and craft chapters", () => {
  it("loads a published page's pictures from the portfolio copies, and the preview from the Studio's", () => {
    const tables = buildSeed();
    const aditi = studentOf(tables, "aditirao");
    const monsoon = tables.projects.find((project) => project.id === ID.project.monsoon)!;
    const item = tables.items.find((candidate) => candidate.id === monsoon.hero_item_id)!;
    item.storage_path = `${aditi.id}/${item.id}.jpg`;
    expect(projectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")?.project.hero.src).toBe(`/api/portfolio/${aditi.id}/${monsoon.id}/${item.id}.jpg`);
    expect(previewProjectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")?.project.hero.src).toBe(`/api/files/${aditi.id}/${item.id}.jpg`);
    expect(chaptersOf(tables, monsoon, { files: "studio" }).flatMap((chapter) => chapter.pictures).find((picture) => picture.id === item.id)?.src).toBe(
      `/api/files/${aditi.id}/${item.id}.jpg`,
    );
    expect(portfolioPictureItems(tables, monsoon).map((picture) => picture.id)).toEqual([item.id]);
    expect(previewProjectPageView(tables, "aditirao", "kolam-knitted")?.project.published).toBe(false);
    expect(previewProjectPageView(tables, "kabirmenon", "kolam-knitted")).toBeNull();
  });

  it("shows a craft study as a chapter only when added to the page and ready to publish", () => {
    const tables = buildSeed();
    const doc = tables.craft_docs[0];
    const project = tables.projects.find((candidate) => candidate.id === doc.project_id)!;
    const slug = project.slug;
    expect(projectPageView(tables, "aditirao", slug)?.craftStudies).toEqual([]);
    doc.added_to_portfolio = true;
    // The seed's study still has placeholders to fill: not shown until it passes its checks.
    expect(projectPageView(tables, "aditirao", slug)?.craftStudies).toEqual([]);
    expect(projectPageView(tables, "aditirao", slug)?.project.template).toBe(project.template);
  });

  it("draws a finished craft study as a chapter after research, with its own photos copied for the page", () => {
    const tables = buildSeed();
    const aditi = studentOf(tables, "aditirao");
    const monsoon = tables.projects.find((project) => project.id === ID.project.monsoon)!;
    // A photo of the visit that is on no stage of the project.
    const photo = { ...tables.items.find((item) => item.id === ID.item.lateriteWall)!, id: "00000000-0000-4000-8000-0000000009f1" };
    photo.storage_path = `${aditi.id}/${photo.id}.jpg`;
    tables.items.push(photo);
    const doc = tables.craft_docs[0];
    Object.assign(doc, {
      ...DABU_WRITTEN,
      id: doc.id,
      project_id: monsoon.id,
      owner_id: aditi.id,
      added_to_portfolio: true,
      steps: DABU_WRITTEN.steps.map((step, index) => ({ ...step, photo_item_ids: index === 0 ? [photo.id] : [] })),
    });
    const page = projectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")!;
    expect(page.craftStudies).toHaveLength(1);
    const [chapter] = page.craftChapters;
    expect(chapter).toMatchObject({
      anchor: "craft-study",
      number: "02.1",
      label: "Craft study",
      title: "Dabu mud-resist printing, Bagru",
      after: 2,
      artisans: "With Artisan A, master printer, Bagru, master printer; Artisan B, dyer",
    });
    expect(chapter.meta).toBe("Rajasthan  |  Visited Jun 20, 2026");
    expect(chapter.steps).toHaveLength(5);
    expect(chapter.steps[0].pictures.map((picture) => picture.src)).toEqual([`/api/portfolio/${aditi.id}/${monsoon.id}/${photo.id}.jpg`]);
    expect(JSON.stringify(chapter)).not.toContain("Artisan name");
    expect(portfolioPictureItems(tables, monsoon).map((item) => item.id)).toContain(photo.id);
    // The preview loads the Studio's own file; taking the study off the page removes the chapter and the copy.
    expect(previewProjectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")?.craftChapters[0].steps[0].pictures[0].src).toBe(
      `/api/files/${aditi.id}/${photo.id}.jpg`,
    );
    doc.added_to_portfolio = false;
    expect(projectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")?.craftChapters).toEqual([]);
    expect(portfolioPictureItems(tables, monsoon).map((item) => item.id)).not.toContain(photo.id);
  });

  it("places a craft study after the brief when the research stage is skipped", () => {
    const tables = buildSeed();
    const doc = tables.craft_docs[0];
    Object.assign(doc, { ...DABU_WRITTEN, id: doc.id, project_id: doc.project_id, owner_id: doc.owner_id, added_to_portfolio: true });
    const research = tables.project_stages.find((stage) => stage.project_id === doc.project_id && stage.stage === "research")!;
    research.skipped_at = "2026-10-03T00:00:00.000Z";
    const page = projectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")!;
    expect(page.craftChapters[0]).toMatchObject({ number: "01.1", after: 1 });
  });

  it("numbers the chapters it shows 01 to N, with no gaps for empty stages, and places a craft study by them", () => {
    const tables = buildSeed();
    const monsoon = tables.projects.find((project) => project.id === ID.project.monsoon)!;
    // Only Brief, Research, Mood and Final keep content; the stages between them are empty.
    const kept = ["brief", "research", "mood", "final"];
    const emptied = tables.project_stages.filter((row) => row.project_id === monsoon.id && !kept.includes(row.stage)).map((row) => row.stage);
    for (const stage of tables.project_stages.filter((row) => row.project_id === monsoon.id && emptied.includes(row.stage))) {
      Object.assign(stage, { title: null, body: null });
    }
    tables.project_items = tables.project_items.filter((link) => !(link.project_id === monsoon.id && emptied.includes(link.stage ?? "")));
    tables.tech_packs = tables.tech_packs.filter((pack) => pack.project_id !== monsoon.id);
    const page = projectPageView(tables, "aditirao", "monsoon-reworked-in-khadi")!;
    expect(page.chapters.map((chapter) => `${chapter.number} ${chapter.label}`)).toEqual([
      "01 Brief",
      "02 Research and craft study",
      "03 Mood and color",
      "04 Final collection",
    ]);

    // A craft study follows research; with research empty, the last chapter before it.
    const doc = tables.craft_docs[0];
    Object.assign(doc, { ...DABU_WRITTEN, id: doc.id, project_id: monsoon.id, owner_id: monsoon.owner_id, added_to_portfolio: true });
    expect(projectPageView(tables, "aditirao", monsoon.slug)!.craftChapters[0]).toMatchObject({ number: "02.1", after: 2 });
    const research = tables.project_stages.find((stage) => stage.project_id === monsoon.id && stage.stage === "research")!;
    Object.assign(research, { title: null, body: null });
    tables.project_items = tables.project_items.filter((link) => !(link.project_id === monsoon.id && link.stage === "research"));
    const withoutResearch = projectPageView(tables, "aditirao", monsoon.slug)!;
    expect(withoutResearch.chapters.map((chapter) => chapter.number)).toEqual(["01", "02", "03"]);
    expect(withoutResearch.craftChapters[0]).toMatchObject({ number: "01.1", after: 1 });
  });

  it("previews an unpublished project's craft study as it will show", () => {
    const tables = buildSeed();
    const doc = tables.craft_docs[0];
    const kolam = tables.projects.find((project) => project.id === ID.project.kolam)!;
    Object.assign(doc, { ...DABU_WRITTEN, id: doc.id, project_id: kolam.id, owner_id: kolam.owner_id, added_to_portfolio: true });
    expect(projectPageView(tables, "aditirao", kolam.slug)).toBeNull();
    expect(previewProjectPageView(tables, "aditirao", kolam.slug)?.craftChapters.map((chapter) => chapter.title)).toEqual([
      "Dabu mud-resist printing, Bagru",
    ]);
  });
});
