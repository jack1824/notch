import { describe, expect, it } from "vitest";
import { activeNavKey, STUDIO_NAV, TOOLS_NAV } from "./studio-nav";

describe("activeNavKey", () => {
  it("matches Today only at /studio", () => {
    expect(activeNavKey("/studio")).toBe("today");
    expect(activeNavKey("/studio/")).toBe("today");
  });

  it("matches a page and everything under it", () => {
    expect(activeNavKey("/studio/swatchbook")).toBe("swatchbook");
    expect(activeNavKey("/studio/workbench/00000000-0000-4000-8000-000000000201")).toBe("workbench");
    expect(activeNavKey("/studio/tools/tech-pack/abc")).toBe("techpack");
    expect(activeNavKey("/studio/someday")).toBe("someday");
    expect(activeNavKey("/studio/tools/reels")).toBe("reels");
  });

  it("does not match prefixes of other words or other areas", () => {
    expect(activeNavKey("/studio/swatchbookish")).toBeNull();
    expect(activeNavKey("/aditirao")).toBeNull();
  });
});

describe("nav lists", () => {
  it("follow the StudioNav mockup order", () => {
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
    expect(TOOLS_NAV.map((item) => item.label)).toEqual([
      "Portfolio generator",
      "3D motion ads",
      "Reel generator",
      "Tech pack builder",
    ]);
  });
});
