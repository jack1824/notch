import { beforeEach, describe, expect, it } from "vitest";
import { projectPageView } from "../data/public";
import { studentOf, workbenchProjectView } from "../data/studio";
import { ID, SHOWCASE_ID } from "../mock";
import type { Profile } from "../types";
import { addItem, EditError, linkItem, publishProject, saveTechPack, setStageBody, type EditContext } from "./edits";
import { deleteItem, deleteProject, itemUsage, projectFootprint } from "./edits-delete";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// Deleting a project and an item (round 3, M6; docs/DATA_MODEL.md, "Deleting") on the seed:
// what each takes with it, what stays, and the pointers that let go.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `del-${++ids}` };

beforeEach(() => {
  t = buildSeed(new Date("2026-10-03T10:00:00Z"));
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

describe("deleteProject", () => {
  it("takes the project and its work, keeps items, samples, exports, the AI log and visits without it", () => {
    const id = SHOWCASE_ID.project.kabirIndigo;
    const project = t.projects.find((candidate) => candidate.id === id)!;
    const footprint = projectFootprint(t, project);
    expect(footprint).toMatchObject({ stages: 9, techPack: false, published: true, tools: { rangePlan: true } });
    expect(footprint.tools.materials).toBeGreaterThan(0);
    expect(footprint.tools.fittings).toBeGreaterThan(0);
    expect(workbenchProjectView(t, kabir, id)?.footprint).toEqual(footprint);
    const items = t.items.length;
    t.print_exports.push({ id: "pe", owner_id: kabir.id, project_id: id, preset: "a3_board", source_kind: "project_pdf", source_item_id: null, preflight: [], storage_path: `${kabir.id}/pe.pdf`, partner_id: null, sent_at: null, created_at: ctx.now } as never);
    const visits = t.events.filter((event) => event.project_id === id).length;
    expect(visits).toBeGreaterThan(0);

    expect(deleteProject(t, kabir, id)).toMatchObject({ title: "Indigo workwear, zero waste", slug: "indigo-workwear-zero-waste", assetFiles: [] });
    for (const name of ["projects", "project_stages", "project_items", "tech_packs", "range_plans", "materials", "fittings", "generated_assets"] as const) {
      expect((t[name] as { id?: string; project_id?: string }[]).some((row) => (row.project_id ?? row.id) === id), name).toBe(false);
    }
    expect(t.items).toHaveLength(items);
    expect(t.print_exports.find((row) => row.id === "pe")?.project_id).toBeNull();
    expect(t.events.filter((event) => event.project_id === id)).toHaveLength(0);
    expect(t.events.filter((event) => event.owner_id === kabir.id && event.project_id === null).length).toBeGreaterThanOrEqual(visits);
    expect(projectPageView(t, "kabirmenon", "indigo-workwear-zero-waste")).toBeNull();
    expect(() => deleteProject(t, aditi, ID.project.monsoon + "x")).toThrow(EditError);
    expect(() => deleteProject(t, aditi, id)).toThrow("That project is not in your Studio.");
  });
});

describe("itemUsage and deleteItem", () => {
  it("lists where a picture is used and what goes with it, then lets every pointer go", () => {
    const usage = itemUsage(t, aditi, ID.item.ajrakh);
    expect(usage.deletes).toEqual({ repeats: 1, colorways: 1 });
    expect(usage.projects.map((project) => project.title)).toContain("Monsoon, reworked in khadi");
    expect(usage.projects.find((project) => project.title.startsWith("Monsoon"))?.places).toContain("references");

    const result = deleteItem(t, aditi, ID.item.ajrakh, ctx);
    expect(result.projectIds).toContain(ID.project.monsoon);
    expect(t.items.some((item) => item.id === ID.item.ajrakh)).toBe(false);
    expect(t.project_items.some((link) => link.item_id === ID.item.ajrakh)).toBe(false);
    expect(t.repeats.filter((repeat) => repeat.owner_id === aditi.id && repeat.motif_item_id === ID.item.ajrakh)).toEqual([]);
    expect(t.colorways.filter((colorway) => colorway.source_item_id === ID.item.ajrakh)).toEqual([]);
    expect(() => deleteItem(t, aditi, ID.item.ajrakh, ctx)).toThrow("That item is not in your Swatchbook.");
  });

  it("moves the cover, keeps a fitting's photo slots in place, and nulls tech pack flats and swatches", () => {
    const project = t.projects.find((candidate) => candidate.id === SHOWCASE_ID.project.kabirIndigo)!;
    const front = addItem(t, kabir, { kind: "image", source: "upload", storage_path: `${kabir.id}/front.jpg`, title: "Front" }, ctx);
    const side = addItem(t, kabir, { kind: "image", source: "upload", storage_path: `${kabir.id}/side.jpg`, title: "Side" }, ctx);
    const fitting = t.fittings.find((candidate) => candidate.project_id === project.id)!;
    fitting.photo_item_ids = [front.id, side.id];
    saveTechPack(t, kabir, project.id, { look_name: "Look 1, chore coat", sizes: ["M"], sample_size: "M", measurements: [], bom: [], flats: { front: front.id, back: null, callouts: [] } }, ctx);
    t.materials.find((material) => material.project_id === project.id)!.swatch_item_id = front.id;
    linkItem(t, kabir, front.id, project.id, "final", ctx);
    linkItem(t, kabir, side.id, project.id, "final", ctx);
    // The seed's final look is first; put the new one first as the cover.
    t.project_items.filter((link) => link.project_id === project.id && link.stage === "final").forEach((link) => {
      link.position = link.item_id === front.id ? 0 : link.position + 1;
    });
    setStageBody(t, kabir, project.id, "brief", "Brief", ctx);
    publishProject(t, kabir, project.id, ctx);
    expect(project.hero_item_id).toBe(front.id);
    const usage = itemUsage(t, kabir, front.id);
    expect(usage.projects[0]).toMatchObject({ cover: true, published: true });
    expect(usage.techPackFlats).toEqual([{ projectTitle: project.title, side: "front" }]);
    expect(usage.photoIn).toMatchObject({ fittings: 1, materials: 1 });

    const result = deleteItem(t, kabir, front.id, ctx);
    expect(result).toMatchObject({ files: [`${kabir.id}/front.jpg`], publishedProjectIds: [project.id] });
    expect(fitting.photo_item_ids).toEqual([null, side.id]);
    expect(t.tech_packs.find((pack) => pack.project_id === project.id)?.flats.front).toBeNull();
    expect(t.materials.find((material) => material.project_id === project.id)?.swatch_item_id).toBeNull();
    expect(project.hero_item_id).not.toBe(front.id);
    expect(project.hero_item_id).not.toBeNull();
  });

  it("refuses another student's item", () => {
    expect(() => itemUsage(t, kabir, ID.item.ajrakh)).toThrow(EditError);
    expect(() => deleteItem(t, kabir, ID.item.ajrakh, ctx)).toThrow(EditError);
  });
});
