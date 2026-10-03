import { describe, expect, it } from "vitest";
import { addItem, createProject, renameProject, type EditContext } from "../store/edits";
import { createStudent } from "../store/edits-profile";
import { createColorway, createRepeat } from "../store/edits-toolkit";
import { buildSeed } from "../store/seed";
import { studentOf } from "./session";
import { swatchbookView, todayView } from "./studio";

// Today for any student (round 3 audit J11.4, J06.5, S4): the projects worked on last, and
// "Just saved" links that name the item and say which tool made a tool's picture.

const NOW = new Date("2026-10-03T06:00:00Z");

function setup() {
  const t = buildSeed(NOW);
  let ids = 0;
  let minute = 0;
  // Each edit a minute after the last, so "newest" is well defined.
  const ctx = (): EditContext => ({
    now: new Date(NOW.getTime() + ++minute * 60_000).toISOString(),
    newId: () => `today-${++ids}`,
  });
  const student = createStudent(t, { fullName: "Today Student", discipline: "textile_design" }, ctx());
  return { t, owner: studentOf(t, student.username), ctx };
}

describe("Today's projects", () => {
  it("are the three worked on last, a new project included, whatever their portfolio order", () => {
    const { t, owner, ctx } = setup();
    const first = createProject(t, owner, { title: "First", color: "#2F3B2C" }, ctx());
    createProject(t, owner, { title: "Second", color: "#7A3B2E" }, ctx());
    createProject(t, owner, { title: "Third", color: "#1F3A5F" }, ctx());
    createProject(t, owner, { title: "Fourth", color: "#8A6D1F" }, ctx());
    expect(todayView(t, owner, NOW).projects.map((row) => row.title)).toEqual(["Fourth", "Third", "Second"]);

    // Working on an older project brings it back up.
    renameProject(t, owner, first.id, "First, again", ctx());
    expect(todayView(t, owner, NOW).projects.map((row) => row.title)).toEqual(["First, again", "Fourth", "Third"]);
  });

  it("show a project made by the seed students too (no seed order kept)", () => {
    const t = buildSeed(NOW);
    const aditi = studentOf(t, "aditirao");
    const made = createProject(t, aditi, { title: "Block print study", color: "#2F3B2C" }, {
      now: "2026-10-03T08:00:00Z",
      newId: () => "today-aditi-1",
    });
    expect(todayView(t, aditi, NOW).projects[0].id).toBe(made.id);
  });
});

describe("Today's Just saved", () => {
  it("names each link by the item, so unnamed uploads never all read 'Uploaded'", () => {
    const { t, owner, ctx } = setup();
    for (let index = 0; index < 4; index += 1) {
      addItem(t, owner, { kind: "image", source: "upload", storage_path: `x/${index}.jpg` }, ctx());
    }
    addItem(t, owner, { kind: "image", source: "upload", title: "Marigold motif", storage_path: "x/m.jpg" }, ctx());
    const tiles = todayView(t, owner, NOW).justSaved;
    expect(tiles).toHaveLength(5);
    expect(tiles.map((tile) => tile.caption)).toEqual(Array(5).fill("Uploaded"));
    expect(tiles[0].label).toBe("Marigold motif");
    // Four pictures from the same day: "Picture, Oct 3" with the time each was saved.
    expect(tiles.slice(1).map((tile) => tile.label)).toEqual([
      "Picture, Oct 3, 11:35 am",
      "Picture, Oct 3, 11:34 am",
      "Picture, Oct 3, 11:33 am",
      "Picture, Oct 3, 11:32 am",
    ]);
    expect(new Set(tiles.map((tile) => tile.label)).size).toBe(5);
  });

  it("numbers labels that the time cannot tell apart", () => {
    const { t, owner } = setup();
    const same: EditContext = { now: "2026-10-03T06:30:00Z", newId: () => crypto.randomUUID() };
    addItem(t, owner, { kind: "image", source: "upload", storage_path: "x/a.jpg" }, same);
    addItem(t, owner, { kind: "image", source: "upload", storage_path: "x/b.jpg" }, same);
    expect(todayView(t, owner, NOW).justSaved.map((tile) => tile.label)).toEqual([
      "Picture, Oct 3, 12:00 pm, 1",
      "Picture, Oct 3, 12:00 pm, 2",
    ]);
  });

  it("says which tool made a repeat tile or a colorway, on Today and in the Swatchbook", () => {
    const { t, owner, ctx } = setup();
    const project = createProject(t, owner, { title: "Prints", color: "#2F3B2C" }, ctx());
    const motif = addItem(t, owner, { kind: "image", source: "upload", storage_path: "x/motif.png" }, ctx());
    const tile = addItem(
      t,
      owner,
      { kind: "image", source: "upload", title: "Repeat tile, half-drop, 28 x 28 cm, 300 DPI", storage_path: "x/tile.png" },
      ctx(),
    );
    const repeat = createRepeat(
      t,
      owner,
      {
        project_id: project.id,
        motif_item_id: motif.id,
        layout: "half_drop",
        tile_w_cm: 28,
        tile_h_cm: 28,
        settings: { scale: 100, rotation: 0, spacing: 0, background: "#F4EFE6" },
        output_item_id: tile.id,
      },
      ctx(),
    );
    const recolor = addItem(
      t,
      owner,
      { kind: "image", source: "upload", title: "Denim colorway", storage_path: "x/denim.png" },
      ctx(),
    );
    createColorway(
      t,
      owner,
      {
        project_id: project.id,
        source_item_id: tile.id,
        repeat_id: repeat.id,
        palette: [{ hex: "#1F3A5F", name: "Denim" }],
        output_item_id: recolor.id,
      },
      ctx(),
    );

    const captions = new Map(todayView(t, owner, NOW).justSaved.map((row) => [row.id, row]));
    expect(captions.get(tile.id)).toMatchObject({ caption: "From Repeat Maker", label: "Repeat tile, half-drop, 28 x 28 cm, 300 DPI" });
    expect(captions.get(recolor.id)).toMatchObject({ caption: "From Colorway Studio", label: "Denim colorway" });
    expect(captions.get(motif.id)?.caption).toBe("Uploaded");

    const cards = new Map(swatchbookView(t, owner).items.map((row) => [row.id, row]));
    expect(cards.get(tile.id)).toMatchObject({ caption: "Repeat Maker", savedFrom: "Made in Repeat Maker" });
    expect(cards.get(recolor.id)).toMatchObject({ caption: "Colorway Studio", savedFrom: "Made in Colorway Studio" });
    expect(cards.get(motif.id)).toMatchObject({ caption: "Upload", savedFrom: "Uploaded" });
  });
});
