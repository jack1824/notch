import { describe, expect, it } from "vitest";
import { ID } from "../mock";
import { buildSeed } from "../store/seed";
import { createProject, editContext } from "../store/edits";
import { studentOf, todayView, workbenchProjectView } from "./studio";

// The builders run on the seed, so nothing here reads or writes the store on disk. The
// default student is Aditi Rao, Textile design (src/lib/data/persona.ts).

const t = buildSeed();
const aditi = studentOf(t, "aditirao");

describe("studentOf", () => {
  it("finds the persona, and falls back to the default student", () => {
    expect(studentOf(t, "kabirmenon").discipline).toBe("fashion_design");
    expect(studentOf(t, "nobody").username).toBe("aditirao");
  });
});

describe("todayView", () => {
  it("shows each project's place among its own stages", () => {
    const today = todayView(t, aditi);
    expect(today.user.disciplineLine).toBe("Textile design, final year");
    expect(today.projects.map((project) => `${project.title}: ${project.stageText}`)).toEqual([
      "Monsoon, reworked in khadi: Stage 7 of 8, application",
      "Kolam, knitted: Stage 4 of 8, motif development",
      "Kora cotton, woven: Stage 5 of 8, repeats, colorways and weaves",
    ]);
    expect(today.insight?.doneTitle).toBe("Monsoon is first on your portfolio");
    expect(today.insight?.projectId).toBe(ID.project.monsoon);
  });
});

describe("workbenchProjectView", () => {
  it("gives the project's own stages with their tools and roles", () => {
    const view = workbenchProjectView(t, aditi, ID.project.monsoon);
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

  it("is null for another student's project", () => {
    expect(workbenchProjectView(t, studentOf(t, "kabirmenon"), ID.project.monsoon)).toBeNull();
  });

  it("opens a new project on its discipline's template, the brief current", () => {
    const tables = buildSeed();
    const project = createProject(tables, aditi, { title: "Kalamkari study", color: "#2F3B2C" }, editContext());
    const view = workbenchProjectView(tables, aditi, project.id);
    expect(view?.stages.map((stage) => stage.label)).toEqual([
      "Brief",
      "Research and craft study",
      "Mood and color",
      "Motif development",
      "Repeats, colorways and weaves",
      "Sampling",
      "Application",
      "Final collection",
    ]);
    expect(view?.stages[0].status).toBe("current");
    expect(view?.initialStage).toBe("brief");
    // A stage with no list of its own shows its template's.
    expect(view?.stages[1].checklist.length).toBeGreaterThan(0);
    expect(view?.missingToPublish).toEqual(["Brief", "Final looks"]);
  });
});
