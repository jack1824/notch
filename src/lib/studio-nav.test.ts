import { describe, expect, it } from "vitest";
import {
  activeNavKey,
  isComingSoon,
  isToolPage,
  MORE_STUDIO_NAV,
  navLabel,
  PROJECT_TOOL_SOON_SLUGS,
  projectToolComingSoon,
  reachableToolGroups,
  SIDEBAR_STUDIO_NAV,
  sidebarToolGroups,
  STUDIO_NAV,
  STUDIO_SOON_SLUGS,
  studioComingSoon,
  TOOL_SOON_SLUGS,
  toolComingSoon,
  toolHref,
} from "./studio-nav";
import { TOOLS } from "./tools";

const PROJECT = "00000000-0000-4000-8000-000000000201";

describe("activeNavKey", () => {
  it("matches Today only at /studio", () => {
    expect(activeNavKey("/studio")).toBe("today");
    expect(activeNavKey("/studio/")).toBe("today");
  });

  it("matches a page and everything under it", () => {
    expect(activeNavKey("/studio/swatchbook")).toBe("swatchbook");
    expect(activeNavKey(`/studio/workbench/${PROJECT}`)).toBe("workbench");
    expect(activeNavKey("/studio/someday")).toBe("someday");
    expect(activeNavKey("/studio/materials")).toBe("materials");
    expect(activeNavKey("/studio/tools/reels")).toBe("reels");
  });

  it("matches the tools by their registry routes", () => {
    expect(activeNavKey("/studio/tools/portfolio-generator")).toBe("portfolio_generator");
    expect(activeNavKey("/studio/tools/motion-ad")).toBe("motion_ad");
    expect(activeNavKey(`/studio/tools/tech-pack/${PROJECT}`)).toBe("tech_pack");
    expect(activeNavKey("/studio/tools/repeat-maker")).toBe("repeat_maker");
    expect(activeNavKey("/studio/tools/colorways")).toBe("colorway_studio");
    expect(activeNavKey("/studio/tools/croquis")).toBe("croqui_library");
    expect(activeNavKey("/studio/samples")).toBe("sample_log");
    expect(activeNavKey("/studio/crafts")).toBe("craft_documenter");
    expect(activeNavKey("/studio/crafts/some-study")).toBe("craft_documenter");
    expect(activeNavKey("/studio/tools/print-studio")).toBe("print_studio");
    expect(activeNavKey("/studio/print")).toBeNull();
  });

  it("picks the most specific match under a project", () => {
    expect(activeNavKey(`/studio/workbench/${PROJECT}/range`)).toBe("range_planner");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/fit`)).toBe("fit_log");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/materials`)).toBe("materials_tracker");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/boards`)).toBe("research_boards");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/lineup`)).toBe("lineup");
    expect(activeNavKey("/studio/workbench/draft/range")).toBe("range_planner");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/mock-jury`)).toBe("workbench");
  });

  it("marks the best item among the ones a menu shows", () => {
    const textileSidebar = [
      ...SIDEBAR_STUDIO_NAV.map((item) => item.key),
      ...sidebarToolGroups("textile_design").flatMap((group) => group.tools),
    ];
    expect(activeNavKey(`/studio/workbench/${PROJECT}/range`, textileSidebar)).toBe("workbench");
    expect(activeNavKey("/studio/tools/repeat-maker", textileSidebar)).toBe("repeat_maker");
    expect(activeNavKey("/studio/tools/motif-tracer", textileSidebar)).toBeNull();
    expect(activeNavKey("/studio", ["workbench"])).toBeNull();
  });

  it("does not match prefixes of other words or other areas", () => {
    expect(activeNavKey("/studio/swatchbookish")).toBeNull();
    expect(activeNavKey("/studio/tools/repeat-makers")).toBeNull();
    expect(activeNavKey("/aditirao")).toBeNull();
  });
});

describe("nav lists", () => {
  it("keep every Studio item, and the sidebar shows the v2 seven", () => {
    expect(STUDIO_NAV.map((item) => item.label)).toEqual([
      "Today",
      "Swatchbook",
      "Workbench",
      "Someday",
      "Front Row",
      "Calendar",
      "Opportunities",
      "Material library",
      "Collaborators",
      "Settings",
    ]);
    expect(SIDEBAR_STUDIO_NAV.map((item) => item.label)).toEqual([
      "Today",
      "Swatchbook",
      "Workbench",
      "Someday",
      "Front Row",
      "Calendar",
      "Opportunities",
    ]);
  });

  it("group the tools by discipline: the branch's own, then the shared ones (DECISIONS, more shared tools)", () => {
    const labels = (discipline: string) =>
      sidebarToolGroups(discipline).map((group) => [group.label, group.tools.map(navLabel)]);
    const shared = ["Portfolio generator", "3D motion ads", "Tech pack builder", "Fabric and trims", "Sample Log", "Craft studies", "Print Studio"];
    expect(labels("textile_design")).toEqual([
      ["Textile tools", ["Repeat Maker", "Colorway Studio", "Weave Draft Studio"]],
      ["Shared tools", shared],
    ]);
    expect(labels("fashion_design")).toEqual([
      ["Fashion design tools", ["Range Planner", "Fit Log"]],
      ["Shared tools", shared],
    ]);
    // A branch without tools of its own has one group.
    expect(labels("knitwear_design")).toEqual([["Tools", shared]]);
  });

  it("reach the tools a discipline's stages offer, once each", () => {
    const [textileBranch] = reachableToolGroups("textile_design");
    expect(textileBranch.tools.slice(3)).toEqual(["research_boards", "motif_tracer"]);
    const [fashionBranch] = reachableToolGroups("fashion_design");
    expect(fashionBranch.tools.slice(2)).toEqual(["research_boards", "croqui_library", "lineup"]);
    for (const discipline of ["textile_design", "fashion_design", "knitwear_design"]) {
      const all = reachableToolGroups(discipline).flatMap((group) => group.tools);
      expect(new Set(all).size).toBe(all.length);
    }
  });
});

describe("toolHref", () => {
  it("opens a project's tools on the given project, else the Workbench", () => {
    const project = { id: PROJECT, href: `/studio/workbench/${PROJECT}` };
    expect(toolHref("range_planner", project)).toBe(`/studio/workbench/${PROJECT}/range`);
    expect(toolHref("tech_pack", project)).toBe(`/studio/tools/tech-pack/${PROJECT}`);
    expect(toolHref("fit_log", null)).toBe("/studio/workbench");
    expect(toolHref("repeat_maker", project)).toBe("/studio/tools/repeat-maker");
    // DECISIONS for the toolkit: /studio/tools/print-studio (SCREENS.md §26 wrote /studio/print).
    expect(toolHref("print_studio", project)).toBe("/studio/tools/print-studio");
    expect(toolHref("lineup", project)).toBe(`/studio/workbench/${PROJECT}/lineup`);
  });
});

describe("coming-soon pages", () => {
  it("cover every tool that is not built, at its own route", () => {
    expect(STUDIO_SOON_SLUGS).toEqual(["opportunities", "materials", "collaborators"]);
    expect([...TOOL_SOON_SLUGS].sort()).toEqual(["croquis", "motif-tracer"]);
    // Line-up stays coming soon at its own route beside the Range Planner.
    expect(PROJECT_TOOL_SOON_SLUGS).toEqual(["boards", "lineup", "mock-jury"]);

    for (const tool of Object.values(TOOLS)) {
      if (tool.built) continue;
      const href = tool.href("p1").split("?")[0];
      const slug = href.split("/").at(-1) ?? "";
      const page = href.startsWith("/studio/tools/")
        ? toolComingSoon(slug)
        : href.startsWith("/studio/workbench/")
          ? projectToolComingSoon(slug)
          : studioComingSoon(slug);
      expect(page, tool.id).not.toBeNull();
    }
  });

  it("name the tool, say what it does and when it arrives, in plain words", () => {
    const tracer = toolComingSoon("motif-tracer");
    expect(tracer?.title).toBe("Motif Tracer");
    expect(tracer?.description).toBe(TOOLS.motif_tracer.description);
    expect(tracer?.tool).toBe(true);
    expect(projectToolComingSoon("boards")?.title).toBe("Research boards");
    expect(projectToolComingSoon("lineup")?.title).toBe("Line-up");
    expect(projectToolComingSoon("mock-jury")?.title).toBe("Mock jury");
    expect(studioComingSoon("opportunities")?.arrives).toBeUndefined();
    expect(studioComingSoon("someday")).toBeNull();
    expect(studioComingSoon("calendar")).toBeNull();
    for (const slug of TOOL_SOON_SLUGS) {
      const arrives = toolComingSoon(slug)?.arrives ?? "";
      expect(arrives).toMatch(/^Arrives /);
      expect(arrives).not.toMatch(/\b[MN]\d\b/);
    }
  });

  it("never time an unbuilt tool by a set of tools that has shipped", () => {
    const pages = [
      ...TOOL_SOON_SLUGS.map((slug) => toolComingSoon(slug)),
      ...PROJECT_TOOL_SOON_SLUGS.filter((slug) => slug !== "mock-jury").map((slug) => projectToolComingSoon(slug)),
    ];
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      expect(page?.arrives, page?.title).toMatch(/^Arrives in a later round/);
      expect(page?.arrives, page?.title).not.toMatch(/after the|studio assistant|next after/);
      expect(page?.status, page?.title).toBeUndefined();
    }
  });

  it("send mock jury practice to the Assistant, where it is built", () => {
    const jury = projectToolComingSoon("mock-jury");
    expect(jury?.status).toBe("In the Assistant");
    expect(jury?.arrives).toBeUndefined();
    expect(jury?.description).toMatch(/Assistant/);
    // The Assistant offers mock jury on the final stage, which every template has.
    expect(jury?.stage).toBe("final");
  });

  it("know the unknown", () => {
    expect(studioComingSoon("swatchbook")).toBeNull();
    expect(toolComingSoon("portfolio-generator")).toBeNull();
    expect(projectToolComingSoon("tech-pack")).toBeNull();
    expect(isComingSoon("motif_tracer")).toBe(true);
    expect(isComingSoon("tech_pack")).toBe(false);
    expect(isComingSoon("someday")).toBe(false);
    expect(isComingSoon("calendar")).toBe(false);
    expect(isComingSoon("opportunities")).toBe(true);
    expect(isComingSoon("swatchbook")).toBe(false);
  });

  it("leave the toolkit's built tools to their own pages", () => {
    const built = [
      "repeat_maker",
      "colorway_studio",
      "weave_studio",
      "sample_log",
      "craft_documenter",
      "print_studio",
      "range_planner",
      "fit_log",
      "materials_tracker",
    ] as const;
    for (const id of built) {
      expect(TOOLS[id].built, id).toBe(true);
      expect(isComingSoon(id), id).toBe(false);
    }
    for (const id of ["research_boards", "croqui_library", "lineup", "motif_tracer"] as const) {
      expect(isComingSoon(id), id).toBe(true);
    }
    for (const slug of ["repeat-maker", "colorways", "weave-studio", "print-studio"]) expect(toolComingSoon(slug), slug).toBeNull();
    for (const slug of ["samples", "crafts", "print"]) expect(studioComingSoon(slug), slug).toBeNull();
    for (const slug of ["range", "fit", "materials"]) expect(projectToolComingSoon(slug), slug).toBeNull();
    // The Material library page is a Studio page, not the project's Fabric and trims.
    expect(studioComingSoon("materials")?.title).toBe("Material library");
  });
});

describe("isToolPage", () => {
  it("is every tool page and none of the Studio's own pages", () => {
    for (const path of [
      "/studio/tools/portfolio-generator",
      "/studio/tools/repeat-maker",
      `/studio/tools/tech-pack/${PROJECT}`,
      "/studio/samples",
      "/studio/crafts",
      "/studio/crafts/some-study",
      "/studio/tools/print-studio",
      `/studio/workbench/${PROJECT}/range`,
      `/studio/workbench/${PROJECT}/mock-jury`,
    ]) {
      expect(isToolPage(path), path).toBe(true);
    }
    for (const path of [
      "/studio",
      "/studio/swatchbook",
      "/studio/workbench",
      `/studio/workbench/${PROJECT}`,
      "/studio/someday",
      "/studio/tools",
      "/aditirao",
    ]) {
      expect(isToolPage(path), path).toBe(false);
    }
  });
});

describe("settings", () => {
  it("is in the phone More sheet and the command menu, not a sidebar row", () => {
    expect(STUDIO_NAV.some((item) => item.key === "settings")).toBe(true);
    expect(MORE_STUDIO_NAV.map((item) => item.key)).toContain("settings");
    expect(SIDEBAR_STUDIO_NAV.map((item) => item.key)).not.toContain("settings");
    expect(activeNavKey("/studio/settings")).toBe("settings");
    expect(isComingSoon("settings")).toBe(false);
  });
});
