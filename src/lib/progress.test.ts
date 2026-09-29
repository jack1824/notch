import { describe, expect, it } from "vitest";
import { ID, projectStages } from "./mock";
import { currentStage, projectProgress } from "./progress";
import type { ProjectStage } from "./types";

function stagesOf(projectId: string): ProjectStage[] {
  return projectStages.filter((stage) => stage.project_id === projectId);
}

describe("projectProgress", () => {
  it("counts completed stages plus the current stage's checklist share", () => {
    expect(projectProgress(stagesOf(ID.project.monsoon))).toBeCloseTo(5.5 / 7, 5);
    expect(projectProgress(stagesOf(ID.project.kolam))).toBeCloseTo(3.5 / 7, 5);
    expect(projectProgress(stagesOf(ID.project.indigo))).toBeCloseTo(1.5 / 7, 5);
  });

  it("handles no stages, all stages done and an empty checklist", () => {
    expect(projectProgress([])).toBe(0);
    const done = stagesOf(ID.project.monsoon).map((stage) => ({
      ...stage,
      completed_at: "2026-10-14T10:00:00+05:30",
    }));
    expect(projectProgress(done)).toBe(1);
    const noChecklist = stagesOf(ID.project.monsoon).map((stage) => ({ ...stage, checklist: [] }));
    expect(projectProgress(noChecklist)).toBeCloseTo(5 / 7, 5);
  });
});

describe("currentStage", () => {
  it("finds the first unfinished stage whatever the input order", () => {
    const shuffled = [...stagesOf(ID.project.monsoon)].reverse();
    expect(currentStage(shuffled)?.stage).toBe("techpack");
  });

  it("returns null when nothing is left", () => {
    expect(currentStage([])).toBeNull();
  });
});
