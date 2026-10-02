import { describe, expect, it } from "vitest";
import { sortByStatus, summarizeChecks } from "./summary";
import type { CheckStatus, PreflightCheck } from "./types";

const check = (id: PreflightCheck["id"], status: CheckStatus): PreflightCheck => ({ id, status, title: id, message: "", detail: {} });

describe("summarizeChecks", () => {
  it("says ready to print when nothing needs fixing, notes included", () => {
    expect(summarizeChecks([check("resolution", "pass"), check("color_mode", "info")])).toEqual({
      errors: 0,
      warnings: 0,
      notes: 1,
      passed: 1,
      toFix: 0,
      tone: "success",
      short: "Ready to print",
      label: "Ready to print",
      blocksExport: false,
    });
    expect(summarizeChecks([]).label).toBe("Ready to print");
  });

  it("counts things to fix, with the levels in words", () => {
    expect(summarizeChecks([check("bleed", "warning")])).toMatchObject({ short: "1 thing to fix", label: "1 thing to fix: 1 warning", tone: "warning" });
    expect(summarizeChecks([check("fonts", "error"), check("bleed", "warning"), check("page_size", "pass")])).toMatchObject({
      short: "2 things to fix",
      label: "2 things to fix: 1 error, 1 warning",
      tone: "error",
      blocksExport: true,
    });
    expect(summarizeChecks([check("fonts", "error"), check("tile_cropped", "error")]).label).toBe("2 things to fix: 2 errors");
  });
});

describe("sortByStatus", () => {
  it("puts errors first, keeping the plan's order within a level", () => {
    const sorted = sortByStatus([
      check("seamless_edges", "pass"),
      check("resolution", "warning"),
      check("fabric_width", "error"),
      check("file_format", "info"),
      check("color_mode", "warning"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["fabric_width", "resolution", "color_mode", "file_format", "seamless_edges"]);
  });
});
