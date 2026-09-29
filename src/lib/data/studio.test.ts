import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { draftProjectView, getToday, getWorkbenchProject } from "./studio";

// Outside a request there is no persona cookie, so these read the default student: Aditi
// Rao, Textile design (src/lib/data/persona.ts).

describe("getToday", () => {
  it("shows each project's place among its own stages", async () => {
    const today = await getToday();
    expect(today.user.disciplineLine).toBe("Textile design, final year");
    expect(today.projects.map((project) => `${project.title}: ${project.stageText}`)).toEqual([
      "Monsoon, reworked in khadi: Stage 7 of 8, application",
      "Kolam, knitted: Stage 4 of 8, motif development",
      "Kora cotton, woven: Stage 5 of 8, repeats, colorways and weaves",
    ]);
    expect(today.insight?.doneTitle).toBe("Monsoon is first on your portfolio");
  });
});

describe("getWorkbenchProject", () => {
  it("gives the project's own stages with their tools and roles", async () => {
    const view = await getWorkbenchProject(ID.project.monsoon);
    expect(view?.stages).toHaveLength(8);
    expect(view?.stages.filter((stage) => stage.techPackStage).map((stage) => stage.key)).toEqual(["application"]);
    expect(view?.stages.filter((stage) => stage.showsPalette).map((stage) => stage.key)).toEqual(["mood"]);
    expect(view?.stages.find((stage) => stage.key === "develop")?.tools).toEqual([
      "repeat_maker",
      "colorway_studio",
      "weave_studio",
    ]);
    expect(view?.initialStage).toBe("application");
    expect(view?.missingToPublish).toEqual([]);
  });
});

describe("draftProjectView", () => {
  it("starts a new project from the student's discipline template", async () => {
    const draft = await draftProjectView("Kalamkari study", "#2F3B2C");
    expect(draft.stages.map((stage) => stage.label)).toEqual([
      "Brief",
      "Research and craft study",
      "Mood and color",
      "Motif development",
      "Repeats, colorways and weaves",
      "Sampling",
      "Application",
      "Final collection",
    ]);
    expect(draft.stages[0].status).toBe("current");
    expect(draft.stages[1].checklist.length).toBeGreaterThan(0);
    expect(draft.missingToPublish).toEqual(["Brief", "Final looks"]);
  });
});
