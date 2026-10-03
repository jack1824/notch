import { describe, expect, it } from "vitest";
import { PROJECT_COLORS, pickProjectColor } from "@/components/studio/workbench/project-colors";

describe("pickProjectColor", () => {
  it("picks a color no other project wears yet", () => {
    const used = PROJECT_COLORS.slice(0, 7).map((option) => option.hex.toLowerCase());
    expect(pickProjectColor(used, () => 0.99)).toBe(PROJECT_COLORS[7].hex);
  });

  it("picks at random among the free ones", () => {
    expect(pickProjectColor([], () => 0)).toBe(PROJECT_COLORS[0].hex);
    expect(pickProjectColor([], () => 0.999)).toBe(PROJECT_COLORS[7].hex);
  });

  it("falls back to any of the eight once every one is taken", () => {
    const all = PROJECT_COLORS.map((option) => option.hex);
    expect(all).toContain(pickProjectColor(all, () => 0.5));
  });
});
