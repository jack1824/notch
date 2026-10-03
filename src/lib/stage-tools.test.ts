import { describe, expect, it } from "vitest";
import { templateFor } from "./disciplines";
import { stageToolLinks } from "./stage-tools";
import { TOOLS } from "./tools";

const PROJECT = "11111111-2222-4333-8444-555555555555";
const OPEN = { techPackStage: false, inProgress: true };

describe("stageToolLinks", () => {
  it("opens a per-project tool on the project, at its own route", () => {
    expect(stageToolLinks(["materials_tracker", "fit_log"], PROJECT, OPEN)).toEqual([
      { id: "materials_tracker", label: "Open Fabric and trims", href: `/studio/workbench/${PROJECT}/materials`, comingSoon: false },
      { id: "fit_log", label: "Open Fit Log", href: `/studio/workbench/${PROJECT}/fit`, comingSoon: false },
    ]);
  });

  it("opens any other built tool with ?project=", () => {
    const [repeat, print] = stageToolLinks(["repeat_maker", "print_studio"], PROJECT, OPEN);
    expect(repeat).toMatchObject({ label: "Open Repeat Maker", href: `/studio/tools/repeat-maker?project=${PROJECT}` });
    expect(print.href).toBe(`/studio/tools/print-studio?project=${PROJECT}`);
  });

  it("names a tool not built yet and links to its coming-soon page", () => {
    expect(stageToolLinks(["range_planner", "lineup", "motif_tracer"], PROJECT, OPEN)).toEqual([
      { id: "range_planner", label: "Open Range Planner", href: `/studio/workbench/${PROJECT}/range`, comingSoon: false },
      { id: "lineup", label: "Line-up", href: `/studio/workbench/${PROJECT}/lineup`, comingSoon: true },
      { id: "motif_tracer", label: "Motif Tracer", href: "/studio/tools/motif-tracer", comingSoon: true },
    ]);
  });

  it("leaves out the tech pack where the stage shows its preview, and lists each tool once", () => {
    expect(stageToolLinks(["tech_pack"], PROJECT, { ...OPEN, techPackStage: true })).toEqual([]);
    expect(stageToolLinks(["tech_pack", "tech_pack"], PROJECT, OPEN).map((link) => link.id)).toEqual(["tech_pack"]);
  });

  it("offers nothing for a finished project", () => {
    expect(stageToolLinks(["materials_tracker", "repeat_maker"], PROJECT, { ...OPEN, inProgress: false })).toEqual([]);
  });

  it("gives every stage of every template a link for each of its tools", () => {
    for (const discipline of ["textile_design", "fashion_design", "knitwear_design"]) {
      for (const stage of templateFor(discipline)) {
        const links = stageToolLinks(stage.tools, PROJECT, OPEN);
        expect(links.map((link) => link.id)).toEqual([...new Set(stage.tools)]);
        for (const link of links) expect(link.comingSoon).toBe(!TOOLS[link.id].built);
      }
    }
  });
});
