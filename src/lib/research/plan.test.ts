import { describe, expect, it } from "vitest";
import { codePlan, fromModel, researchPlanner, sanitizePlan, scrub, type PlanOutput } from "./plan";

const MODEL: PlanOutput = {
  topic: "ajrakh",
  restated: "Ajrakh for a resort print story",
  intent: ["craft"],
  must_terms: ["ajrakh", "block print", "Ismail"],
  expand_terms: ["resist printing", "Kutch"],
  place: null,
  date_from: null,
  date_to: null,
  queries: {
    museums: "ajrakh textile",
    images: "ajrakh printing see https://evil.example/x and mail me@example.com",
    scholarly: "ajrakh one two three four five six seven eight nine ten",
    books: "ajrakh",
    encyclopedia: "Ajrak",
    video: null,
    web: "@someone ajrakh documentation 1234567",
  },
  clarify: null,
  covers: ["how it is printed"],
};

describe("sanitizePlan", () => {
  it("takes addresses, emails, handles and long numbers out of what leaves Notch, and caps queries at 8 words", () => {
    const plan = fromModel(MODEL, "ajrakh block print for a resort story");
    expect(plan.queries.images).toBe("ajrakh printing see and mail");
    expect(plan.queries.scholarly?.split(" ")).toHaveLength(8);
    expect(plan.queries.web).toBe("ajrakh documentation");
    expect(scrub("see www.example.com/x or a@b.co, @handle 99999")).toBe("see or ,");
  });

  it("keeps a must-term only when the question or the alias table has it", () => {
    const plan = fromModel(MODEL, "ajrakh block print for a resort story");
    expect(plan.mustTerms).toEqual(["ajrakh", "block print"]);
  });

  it("keeps the craft the question names even when the model leaves it out", () => {
    const plan = fromModel({ ...MODEL, must_terms: ["korvai"] }, "Kanchipuram silk korvai");
    expect(plan.mustTerms).toEqual(["kanchipuram", "korvai"]);
  });

  it("puts dates in order and falls back to the question when nothing usable is left", () => {
    const plan = sanitizePlan({ ...fromModel(MODEL, "x"), dateFrom: 1979, dateTo: 1970, mustTerms: ["invented"] }, "1970s workwear");
    expect([plan.dateFrom, plan.dateTo]).toEqual([1970, 1979]);
    expect(plan.mustTerms).toEqual(["workwear"]);
  });
});

describe("codePlan", () => {
  it("plans the five check questions from the alias table", () => {
    expect(codePlan("ajrakh block print", "all").mustTerms).toEqual(["ajrakh", "ajrak"]);
    expect(codePlan("Kanchipuram silk korvai", "all").mustTerms).toEqual(["kanchipuram", "kancheepuram", "korvai"]);
    expect(codePlan("zero waste pattern cutting", "all").mustTerms).toEqual(["zero waste", "pattern cutting"]);
    expect(codePlan("Toda embroidery", "all").mustTerms).toEqual(["toda", "pukhoor"]);
    const workwear = codePlan("1970s workwear", "all");
    expect(workwear.mustTerms).toEqual(["workwear"]);
    expect([workwear.dateFrom, workwear.dateTo]).toEqual([1970, 1979]);
    expect(workwear.expandTerms).toContain("boiler suit");
    expect(workwear.by).toBe("code");
  });

  it("searches museums and books by the craft alone, and asks about an ambiguous term", () => {
    const plan = codePlan("Kanchipuram silk korvai", "all");
    expect(plan.queries.museums).toBe("kanchipuram");
    expect(codePlan("Chettinad ideas", "all").clarify?.options).toContain("Kandangi cotton saris");
    expect(codePlan("zero waste pattern cutting", "all").intent).not.toContain("craft");
  });
});

describe("the planner", () => {
  it("is shown the question, the stage and the project's tags, never notes; every field required for strict mode", () => {
    const input = researchPlanner.input.parse({ question: "ajrakh", scope: "all", discipline: "textile_design", stage: "Research and craft study", project_title: "Test project", tags: ["block print"] });
    const { parts } = researchPlanner.build(input, { studentId: "s", discipline: "textile_design", today: "2026-10-03", project: null, items: [], passages: [] });
    const text = parts.map((part) => (part as { text: string }).text).join("\n");
    expect(text).toContain("Research and craft study");
    expect(text).toContain("known_spellings");
    expect(text).not.toContain("note");
    expect(researchPlanner.check(MODEL, input, { studentId: "s", discipline: "", today: "", project: null, items: [], passages: [] })).toEqual([]);
  });
});
