import { afterEach, describe, expect, it } from "vitest";
import { createProject, type EditContext } from "../store/edits";
import { createStudent } from "../store/edits-profile";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import { comingUpView } from "./coming-up";
import { frontRowViews } from "./front-row";
import { instancePersona, isPersonaUsername } from "./persona";
import { previewProjectPageView, portfolioView, projectPageView } from "./public";
import { studentOf } from "./session";
import { settingsView } from "./settings";
import { shellView, swatchbookView, techPackView, todayView, workbenchListView, workbenchProjectView } from "./studio";

// No hardcoding (round 3): any student in the store is a student, a brand-new one included.
// Every Studio view works for a student made on /dev with nothing yet, and their first project
// starts with their branch's stages.

const NOW = new Date("2026-10-03T06:00:00Z");
let ids = 0;
const ctx: EditContext = { now: NOW.toISOString(), newId: () => `fresh-${++ids}` };

afterEach(() => {
  delete process.env.NOTCH_DEFAULT_PERSONA;
});

function withFreshStudent(discipline: "fashion_design" | "textile_design"): { t: Tables; username: string } {
  const t = buildSeed(NOW);
  const student = createStudent(t, { fullName: "Fresh Student", discipline }, ctx);
  return { t, username: student.username };
}

describe("the persona", () => {
  it("is any student in the store; an unknown name falls back to the instance's student, then the first", () => {
    const { t, username } = withFreshStudent("textile_design");
    expect(studentOf(t, username).full_name).toBe("Fresh Student");
    expect(studentOf(t, "nobody").username).toBe(t.profiles[0].username);
    process.env.NOTCH_DEFAULT_PERSONA = "kabirmenon";
    expect(instancePersona()).toBe("kabirmenon");
    expect(studentOf(t, "nobody").username).toBe("kabirmenon");
    expect(studentOf(t, "").username).toBe("kabirmenon");
    process.env.NOTCH_DEFAULT_PERSONA = "Not a username!";
    expect(instancePersona()).toBeNull();
    expect(isPersonaUsername("freshstudent")).toBe(true);
    expect(isPersonaUsername("studio")).toBe(false);
    expect(isPersonaUsername("../x")).toBe(false);
  });
});

describe("a brand-new student", () => {
  it.each(["textile_design", "fashion_design"] as const)("sees honest empty views (%s)", (discipline) => {
    const { t, username } = withFreshStudent(discipline);
    const owner = studentOf(t, username);
    const today = todayView(t, owner, NOW);
    expect(today.projects).toEqual([]);
    expect(today.justSaved).toEqual([]);
    expect(today.someday).toEqual([]);
    expect(today.opportunities).toEqual([]);
    expect(today.comingUp).toEqual([]);
    expect(today.thisWeek).toEqual([]);
    expect(today.frontRow).toMatchObject({ insight: { rule: 4 }, hasPublished: false, thisWeek: [] });
    expect(shellView(t, owner).projects).toEqual([]);
    expect(swatchbookView(t, owner).items).toEqual([]);
    expect(workbenchListView(t, owner)).toEqual({ active: [], finished: [] });
    expect(frontRowViews(t, owner, NOW).season).toMatchObject({ hasData: false, hasPublished: false });
    expect(comingUpView(t, owner, NOW).total).toBe(0);
    expect(portfolioView(t, username)?.projects).toEqual([]);
    expect(settingsView(t, owner)).toMatchObject({ discipline, theme: "light", projects: { active: [], finished: [] } });
  });

  it("gets their branch's stages on a first project, with a Workbench, preview and tech pack that work", () => {
    const { t, username } = withFreshStudent("fashion_design");
    const owner = studentOf(t, username);
    const project = createProject(t, owner, { title: "Denim chore jacket", color: "#2E3A87" }, ctx);
    const view = workbenchProjectView(t, owner, project.id)!;
    expect(view.stages.map((stage) => stage.key)).toEqual(["brief", "research", "concept", "ideation", "range", "materials", "fit", "techpack", "final"]);
    expect(view.stages.every((stage) => stage.pictures.length === 0 && stage.hint !== stage.body)).toBe(true);
    expect(view).toMatchObject({ madeFrom: [], references: [], picker: [], moodPalette: [], missingToPublish: ["Brief", "Final looks"] });
    expect(view.project).toMatchObject({ previewHref: `/${username}/denim-chore-jacket/preview`, finished: false, showAiLog: true });
    expect(techPackView(t, owner, project.id)?.project.garment).toBe("jacket");
    expect(projectPageView(t, username, "denim-chore-jacket")).toBeNull();
    expect(previewProjectPageView(t, username, "denim-chore-jacket")?.project.title).toBe("Denim chore jacket");
    expect(previewProjectPageView(t, "aditirao", "denim-chore-jacket")).toBeNull();
    expect(todayView(t, owner, NOW).projects[0].stageText).toBe("Stage 1 of 9, brief");
    expect(settingsView(t, owner).projects.active[0].meta).toEqual(["Fashion design stages", "9 stages"]);
  });
});
