import { describe, expect, it } from "vitest";
import { ID, projectStages, SHOWCASE_ID } from "./mock";
import { countedStages, currentStage, projectProgress } from "./progress";
import type { ProjectStage } from "./types";

function stagesOf(projectId: string): ProjectStage[] {
  return projectStages.filter((stage) => stage.project_id === projectId);
}

describe("projectProgress", () => {
  it("counts completed stages plus the current stage's checklist share, over the project's stages", () => {
    // Textile Design, 8 stages: Monsoon has 6 done and half of Application's checklist.
    expect(projectProgress(stagesOf(ID.project.monsoon))).toBeCloseTo(6.5 / 8, 5);
    // Kolam: 3 done, two of Motif development's three items.
    expect(projectProgress(stagesOf(ID.project.kolam))).toBeCloseTo((3 + 2 / 3) / 8, 5);
    // Kora cotton: 4 done, two of three items in Repeats, colorways and weaves.
    expect(projectProgress(stagesOf(SHOWCASE_ID.project.kora))).toBeCloseTo((4 + 2 / 3) / 8, 5);
    // Fashion Design, 9 stages: Kabir's Indigo workwear has 6 done and one of three fit items.
    expect(projectProgress(stagesOf(SHOWCASE_ID.project.kabirIndigo))).toBeCloseTo((6 + 1 / 3) / 9, 5);
  });

  it("handles no stages, all stages done and an empty checklist", () => {
    expect(projectProgress([])).toBe(0);
    const done = stagesOf(ID.project.monsoon).map((stage) => ({
      ...stage,
      completed_at: "2026-10-14T10:00:00+05:30",
    }));
    expect(projectProgress(done)).toBe(1);
    const noChecklist = stagesOf(ID.project.monsoon).map((stage) => ({ ...stage, checklist: [] }));
    expect(projectProgress(noChecklist)).toBeCloseTo(6 / 8, 5);
  });

  it("leaves skipped stages out of the count", () => {
    const skipped = stagesOf(ID.project.monsoon).map((stage) =>
      stage.stage === "develop" ? { ...stage, completed_at: null, skipped_at: "2026-08-10T10:00:00+05:30" } : stage,
    );
    // 5 of the 7 counted stages done, plus half of Application.
    expect(countedStages(skipped)).toHaveLength(7);
    expect(projectProgress(skipped)).toBeCloseTo(5.5 / 7, 5);
  });
});

describe("currentStage", () => {
  it("finds the first unfinished stage whatever the input order", () => {
    const shuffled = [...stagesOf(ID.project.monsoon)].reverse();
    expect(currentStage(shuffled)?.stage).toBe("application");
  });

  it("passes over skipped stages", () => {
    const skipped = stagesOf(ID.project.kolam).map((stage) =>
      stage.stage === "motif" ? { ...stage, skipped_at: "2026-09-20T10:00:00+05:30" } : stage,
    );
    expect(currentStage(skipped)?.stage).toBe("develop");
  });

  it("returns null when nothing is left", () => {
    expect(currentStage([])).toBeNull();
  });
});
