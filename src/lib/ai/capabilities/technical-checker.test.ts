import { describe, expect, it } from "vitest";
import { aditiContext } from "../eval/fixtures";
import { technicalChecker, technicalCheckerInput, type TechnicalCheckerOutput } from "./technical-checker";

const ctx = aditiContext();
const input = technicalCheckerInput.parse({
  subject: "repeat",
  data: { layout: "half_drop", tile_w_cm: 28, tile_h_cm: 28, dpi: 120 },
  rules: [
    { id: "seamless_edges", status: "pass", title: "Seamless edges", message: "Edges match." },
    { id: "fabric_width", status: "warning", title: "Fits 44 inch fabric", message: "A 28 cm tile leaves a 0.6 cm sliver on 112 cm." },
    { id: "resolution", status: "error", title: "Resolution at print size", message: "120 DPI at 28 cm; 150 is the minimum." },
    { id: "color_mode", status: "info", title: "Color mode", message: "RGB for digital printing." },
  ],
  use: "stole",
});

const answer = (over: Partial<TechnicalCheckerOutput> = {}): TechnicalCheckerOutput => ({
  explanations: [
    { rule_id: "fabric_width", plain_language: "The printer would cut a thin sliver at the edge.", suggested_fix: "Try a 28 cm tile on 58 inch fabric, or 22.4 cm on 44 inch." },
    { rule_id: "resolution", plain_language: "At 120 DPI the print will look soft.", suggested_fix: "Export from a 300 DPI source." },
  ],
  extra_issues: [{ severity: "info", location: "tile", finding: "The stole will be seen up close.", suggested_fix: "Check the motif at full size." }],
  issues: [],
  ...over,
});

describe("technical_checker", () => {
  it("lists the results to explain in the request", () => {
    const { parts } = technicalChecker.build(input, ctx);
    expect(JSON.parse((parts.at(-1) as { text: string }).text).request).toEqual({
      task: "Explain the 3 rule results that did not pass, and add what the rules missed.",
      to_explain: ["fabric_width", "resolution", "color_mode"],
    });
  });

  it("wants every error and warning explained, and only real rule ids", () => {
    expect(technicalChecker.check(answer(), input, ctx)).toEqual([]);
    const issues = technicalChecker.check(answer({ explanations: [{ ...answer().explanations[0], rule_id: "seamless_edges" }] }), input, ctx);
    expect(issues).toEqual([
      'explanations[0].rule_id "seamless_edges" is not a rule result that needs explaining (fabric_width, resolution, color_mode).',
      'Explain the rule result "fabric_width" (Fits 44 inch fabric).',
      'Explain the rule result "resolution" (Resolution at print size).',
    ]);
  });

  it("keeps every rule result at the rule's severity, first, whatever the model says", () => {
    const finished = technicalChecker.finish(answer(), input, ctx);
    expect(finished.issues.map((issue) => [issue.from, issue.rule_id, issue.severity])).toEqual([
      ["rule", "resolution", "error"],
      ["rule", "fabric_width", "warning"],
      ["rule", "color_mode", "info"],
      ["assistant", null, "info"],
    ]);
    expect(finished.issues[0]).toMatchObject({ finding: "120 DPI at 28 cm; 150 is the minimum.", explanation: "At 120 DPI the print will look soft." });
    expect(finished.issues[2].explanation).toBeNull();
  });

  it("says when there is nothing to fix", () => {
    const passing = technicalCheckerInput.parse({ ...input, rules: [input.rules[0]] });
    expect(JSON.parse((technicalChecker.build(passing, ctx).parts.at(-1) as { text: string }).text).request.to_explain).toEqual([]);
    const finished = technicalChecker.finish(answer({ explanations: [], extra_issues: [] }), passing, ctx);
    expect(technicalChecker.summary(finished, passing)).toBe("Repeat file checked: nothing to fix");
    expect(technicalChecker.summary(technicalChecker.finish(answer(), input, ctx), input)).toBe("Repeat file checked: 1 error, 1 warning");
  });
});
