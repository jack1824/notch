import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { editItemDetails } from "../store/edits";
import { buildSeed } from "../store/seed";
import { creditOf, portfolioView, projectPageView, showcaseView } from "./public";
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
    expect(page?.project.hero).toMatchObject({ color: "#8E3328", garment: "dress" });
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
  it("gives the homepage's four graduate-show projects with their students", () => {
    const entries = showcaseView(t);
    expect(entries.map(({ card }) => `${card.title} / ${card.owner.fullName}`)).toEqual([
      "Monsoon, reworked in khadi / Aditi Rao",
      "Indigo workwear, zero waste / Kabir Menon",
      "Kolam, knitted / Meera Iyer",
      "Moss, a tailoring study / Rhea D'Souza",
    ]);
    expect(entries.map(({ card }) => card.hero.garment)).toEqual(["dress", "jacket", "kurta", "trouser"]);
  });
});
