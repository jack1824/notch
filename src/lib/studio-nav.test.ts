import { describe, expect, it } from "vitest";
import {
  activeNavKey,
  isComingSoon,
  isToolPage,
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
    expect(activeNavKey("/studio/print")).toBe("print_studio");
  });

  it("picks the most specific match under a project", () => {
    expect(activeNavKey(`/studio/workbench/${PROJECT}/range`)).toBe("range_planner");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/fit`)).toBe("fit_log");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/materials`)).toBe("materials_tracker");
    expect(activeNavKey(`/studio/workbench/${PROJECT}/boards`)).toBe("research_boards");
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

  it("group the tools by discipline, as StudioNav.dc.html v2", () => {
    const labels = (discipline: string) =>
      sidebarToolGroups(discipline).map((group) => [group.label, group.tools.map(navLabel)]);
    expect(labels("textile_design")).toEqual([
      ["Textile tools", ["Repeat Maker", "Colorway Studio", "Weave Draft Studio", "Sample Log", "Craft studies"]],
      ["Shared tools", ["Portfolio generator", "3D motion ads", "Tech pack builder", "Print Studio"]],
    ]);
    expect(labels("fashion_design")).toEqual([
      ["Fashion design tools", ["Range Planner", "Fit Log", "Tech pack builder"]],
      ["Shared tools", ["Portfolio generator", "3D motion ads", "Print Studio"]],
    ]);
    // A branch without tools of its own has one group.
    expect(labels("knitwear_design")).toEqual([
      ["Tools", ["Portfolio generator", "3D motion ads", "Tech pack builder", "Print Studio"]],
    ]);
  });

  it("reach the tools a discipline's stages offer, once each", () => {
    const [textileBranch] = reachableToolGroups("textile_design");
    expect(textileBranch.tools.slice(5)).toEqual(["research_boards", "motif_tracer"]);
    const [fashionBranch] = reachableToolGroups("fashion_design");
    expect(fashionBranch.tools.slice(3)).toEqual([
      "research_boards",
      "croqui_library",
      "lineup",
      "materials_tracker",
    ]);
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
  });

  it("carries a draft's title and color", () => {
    const draft = { id: "draft", href: "/studio/workbench/draft?title=Kalamkari&color=2F3B2C" };
    expect(toolHref("tech_pack", draft)).toBe("/studio/tools/tech-pack/draft?title=Kalamkari&color=2F3B2C");
    expect(toolHref("fit_log", draft)).toBe("/studio/workbench/draft/fit?title=Kalamkari&color=2F3B2C");
  });
});

describe("coming-soon pages", () => {
  it("cover every tool that is not built, at its own route", () => {
    expect(STUDIO_SOON_SLUGS).toEqual([
      "someday",
      "calendar",
      "opportunities",
      "materials",
      "collaborators",
      "crafts",
      "samples",
      "print",
    ]);
    expect([...TOOL_SOON_SLUGS].sort()).toEqual(
      ["colorways", "croquis", "motif-tracer", "repeat-maker", "weave-studio"].sort(),
    );
    expect(PROJECT_TOOL_SOON_SLUGS).toEqual(["boards", "range", "materials", "fit", "mock-jury"]);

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
    const repeat = toolComingSoon("repeat-maker");
    expect(repeat?.title).toBe("Repeat Maker");
    expect(repeat?.description).toBe(TOOLS.repeat_maker.description);
    expect(repeat?.tool).toBe(true);
    expect(projectToolComingSoon("range")?.title).toBe("Range Planner");
    expect(projectToolComingSoon("mock-jury")?.title).toBe("Mock jury");
    expect(studioComingSoon("print")?.title).toBe("Print Studio");
    expect(studioComingSoon("someday")?.arrives).toBeUndefined();
    for (const slug of TOOL_SOON_SLUGS) {
      const arrives = toolComingSoon(slug)?.arrives ?? "";
      expect(arrives).toMatch(/^Arrives /);
      expect(arrives).not.toMatch(/\b[MN]\d\b/);
    }
  });

  it("know the unknown", () => {
    expect(studioComingSoon("swatchbook")).toBeNull();
    expect(toolComingSoon("portfolio-generator")).toBeNull();
    expect(projectToolComingSoon("tech-pack")).toBeNull();
    expect(isComingSoon("repeat_maker")).toBe(true);
    expect(isComingSoon("tech_pack")).toBe(false);
    expect(isComingSoon("someday")).toBe(true);
    expect(isComingSoon("swatchbook")).toBe(false);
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
      "/studio/print",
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
