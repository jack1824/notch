import { describe, expect, it } from "vitest";
import { TOOLS, sidebarTools } from "../tools";
import {
  DISCIPLINES,
  disciplineLabel,
  FASHION_DESIGN_STAGES,
  GENERAL_STAGES,
  templateFor,
  TEXTILE_DESIGN_STAGES,
} from ".";

describe("stage templates", () => {
  it("follow docs/BRANCH_AI_PLAN.md §3", () => {
    expect(FASHION_DESIGN_STAGES.map((stage) => stage.label)).toEqual([
      "Brief",
      "Research",
      "Concept and mood",
      "Ideation sketches",
      "Range plan",
      "Fabric and trims",
      "Pattern, toile and fit",
      "Tech pack",
      "Final looks",
    ]);
    expect(TEXTILE_DESIGN_STAGES.map((stage) => stage.label)).toEqual([
      "Brief",
      "Research and craft study",
      "Mood and color",
      "Motif development",
      "Repeats, colorways and weaves",
      "Sampling",
      "Application",
      "Final collection",
    ]);
    expect(GENERAL_STAGES).toHaveLength(7);
  });

  it("give every stage a unique, anchor-safe key, a hint and a checklist", () => {
    for (const stages of [FASHION_DESIGN_STAGES, TEXTILE_DESIGN_STAGES, GENERAL_STAGES]) {
      const keys = stages.map((stage) => stage.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const stage of stages) {
        expect(stage.key).toMatch(/^[a-z0-9_]+$/);
        expect(stage.hint.length).toBeGreaterThan(20);
        expect(stage.defaultChecklist.length).toBeGreaterThan(0);
      }
      // Publishing needs a brief and final looks, so every template has both.
      expect(keys[0]).toBe("brief");
      expect(keys.at(-1)).toBe("final");
      // Exactly one stage shows the named palette.
      expect(stages.filter((stage) => stage.showsPalette)).toHaveLength(1);
    }
  });

  it("never claim work is done in a hint", () => {
    for (const stage of [...FASHION_DESIGN_STAGES, ...TEXTILE_DESIGN_STAGES, ...GENERAL_STAGES]) {
      expect(stage.hint).not.toMatch(/ (are|is) (in|done|finished)\b/);
    }
  });
});

describe("disciplines", () => {
  it("pick the template, general for branches without one", () => {
    expect(templateFor("fashion_design")).toBe(FASHION_DESIGN_STAGES);
    expect(templateFor("textile_design")).toBe(TEXTILE_DESIGN_STAGES);
    expect(templateFor("knitwear_design")).toBe(GENERAL_STAGES);
    expect(templateFor("something_new")).toBe(GENERAL_STAGES);
  });

  it("offer only Fashion Design and Textile Design for now", () => {
    expect(DISCIPLINES.filter((discipline) => discipline.available).map((discipline) => discipline.key)).toEqual([
      "fashion_design",
      "textile_design",
    ]);
  });

  it("label keys in sentence case, even unknown ones", () => {
    expect(disciplineLabel("textile_design")).toBe("Textile design");
    expect(disciplineLabel("knitwear_design")).toBe("Knitwear design");
    expect(disciplineLabel("costume_design")).toBe("Costume design");
  });
});

describe("tools", () => {
  it("cover every tool a stage names", () => {
    for (const stage of [...FASHION_DESIGN_STAGES, ...TEXTILE_DESIGN_STAGES, ...GENERAL_STAGES]) {
      for (const tool of stage.tools) expect(TOOLS[tool]).toBeDefined();
    }
  });

  it("split the sidebar into each branch's own tools and the shared ones (DECISIONS, more shared tools)", () => {
    const shared = ["Portfolio generator", "3D motion ads", "Tech pack builder", "Fabric and trims", "Sample Log", "Craft studies", "Print Studio"];
    expect(sidebarTools("textile_design").branch.map((id) => TOOLS[id].label)).toEqual(["Repeat Maker", "Colorway Studio", "Weave Draft Studio"]);
    expect(sidebarTools("textile_design").shared.map((id) => TOOLS[id].label)).toEqual(shared);
    expect(sidebarTools("fashion_design").branch.map((id) => TOOLS[id].label)).toEqual(["Range Planner", "Fit Log"]);
    expect(sidebarTools("fashion_design").shared.map((id) => TOOLS[id].label)).toEqual(shared);
    expect(sidebarTools("leather_design")).toMatchObject({ branch: [], branchLabel: null });
    expect(sidebarTools("leather_design").shared.map((id) => TOOLS[id].label)).toEqual(shared);
  });

  it("route project tools to the project", () => {
    expect(TOOLS.fit_log.href("p1")).toBe("/studio/workbench/p1/fit");
    expect(TOOLS.tech_pack.href("p1")).toBe("/studio/tools/tech-pack/p1");
    expect(TOOLS.fit_log.href(null)).toBe("/studio/workbench");
  });
});
