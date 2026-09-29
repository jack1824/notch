import { describe, expect, it } from "vitest";
import { getPortfolio, getProjectPage, getShowcase } from "./public";

describe("getPortfolio", () => {
  it("lists a student's published projects in portfolio order", async () => {
    const portfolio = await getPortfolio("aditirao");
    expect(portfolio?.profile.full_name).toBe("Aditi Rao");
    expect(portfolio?.projects.map((project) => project.title)).toEqual([
      "Monsoon, reworked in khadi",
      "Chettinad tiles, a print study",
      "Kora cotton, woven",
      "Leaf, a natural dye archive",
    ]);
  });

  it("never shows unpublished projects and returns null for unknown students", async () => {
    const portfolio = await getPortfolio("aditirao");
    expect(portfolio?.projects.some((project) => project.title === "Kolam, knitted")).toBe(false);
    expect(await getPortfolio("nobody")).toBeNull();
  });
});

describe("getProjectPage", () => {
  it("builds Monsoon's eight Textile Design chapters, mood board palette and tech pack excerpt", async () => {
    const page = await getProjectPage("aditirao", "monsoon-reworked-in-khadi");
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

  it("keeps the brief apart from the description and names the hero only once", async () => {
    for (const [username, slug] of [
      ["aditirao", "monsoon-reworked-in-khadi"],
      ["aditirao", "kora-cotton-woven"],
      ["rheadsouza", "moss-a-tailoring-study"],
    ]) {
      const page = await getProjectPage(username, slug);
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

  it("shows only chapters with content", async () => {
    const page = await getProjectPage("aditirao", "kora-cotton-woven");
    expect(page?.chapters.map((chapter) => chapter.stage)).toEqual(["brief", "final"]);
  });

  it("returns null for unpublished projects and unknown slugs", async () => {
    expect(await getProjectPage("aditirao", "kolam-knitted")).toBeNull();
    expect(await getProjectPage("aditirao", "nope")).toBeNull();
    expect(await getProjectPage("nobody", "monsoon-reworked-in-khadi")).toBeNull();
  });
});

describe("getShowcase", () => {
  it("gives the homepage's four graduate-show projects with their students", async () => {
    const entries = await getShowcase();
    expect(entries.map(({ card }) => `${card.title} / ${card.owner.fullName}`)).toEqual([
      "Monsoon, reworked in khadi / Aditi Rao",
      "Indigo workwear, zero waste / Kabir Menon",
      "Kolam, knitted / Meera Iyer",
      "Moss, a tailoring study / Rhea D'Souza",
    ]);
    expect(entries.map(({ card }) => card.hero.garment)).toEqual(["dress", "jacket", "kurta", "trouser"]);
  });
});
