import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/color";
import { TEMPLATES, templateById } from "@/lib/templates";
import { chapterLayout, scaledSize, templateField, templateLook, templateSheet } from "./template-look";

const others = TEMPLATES.filter((template) => template.id !== "editorial");

describe("templateField", () => {
  it("is 6% of the text color into the page", () => {
    expect(templateField(templateById("editorial"))).toBe("#F1F1F2");
    const monochrome = templateField(templateById("monochrome"));
    expect(contrastRatio(monochrome, "#000000")).toBeLessThan(1.5);
  });
});

describe("templateLook", () => {
  it("leaves Editorial as the approved page", () => {
    expect(templateLook(templateById("editorial"))).toBeNull();
  });

  it.each(others.map((template) => [template.id, template] as const))("keeps %s readable", (_id, template) => {
    const look = templateLook(template)!;
    const bg = template.background;
    for (const token of ["--ink", "--ink-2", "--chalk", "--indigo"] as const) {
      expect(contrastRatio(look.vars[token], bg), token).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(look.vars["--on-ink"], look.vars["--ink"])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(look.vars["--on-indigo"], look.vars["--indigo"])).toBeGreaterThanOrEqual(4.5);
    expect(look.vars["--line-soft"]).not.toBe(bg);
    expect(look.vars["--portfolio"]).toBe(bg);
  });

  it("reads Monochrome as dark and the rest as light", () => {
    expect(others.filter((template) => templateLook(template)!.theme === "dark").map((template) => template.id)).toEqual([
      "monochrome",
    ]);
    expect(templateLook(templateById("monochrome"))!.vars["--indigo"]).toBe("#9AA6F2");
    expect(templateLook(templateById("zine"))!.vars["--indigo"]).toBe("#2E3A87");
  });

  it("sets each template's heading face, weight, scale and picture side", () => {
    const row = (id: Parameters<typeof templateById>[0]) => {
      const template = templateById(id);
      const look = templateLook(template)!;
      return [look.vars["--font-instrument-serif"] ?? "serif", look.headingWeight, look.vars["--text-60"], look.layout];
    };
    expect(row("atelier")).toEqual(["serif", 400, "55px", "beside"]);
    expect(row("monochrome")).toEqual(["serif", 400, "60px", "beside"]);
    expect(row("zine")).toEqual(["var(--font-space-grotesk)", 700, "63px", "beside-reverse"]);
    expect(row("runway")).toEqual(["var(--font-bodoni-moda)", 500, "52px", "lineup"]);
    expect(row("archive")).toEqual(["var(--font-plex-mono)", 400, "35px", "beside"]);
    expect(row("swiss")).toEqual(["var(--font-space-grotesk)", 700, "55px", "beside"]);
    expect(row("craft")).toEqual(["var(--font-bodoni-moda)", 500, "52px", "beside-reverse"]);
    expect(scaledSize(88, templateById("zine"))).toBe(92);
    expect(chapterLayout(templateById("editorial"))).toBe("beside");
  });
});

describe("templateSheet", () => {
  it.each(others.map((template) => [template.id, template] as const))("scopes every rule of %s to its page", (id, template) => {
    const sheet = templateSheet(templateLook(template)!);
    const selectors = sheet.split("\n").map((rule) => rule.slice(0, rule.indexOf("{")));
    for (const selector of selectors) {
      expect(selector.startsWith(`[data-template="${id}"]`) || selector.startsWith(`:root:has([data-template="${id}"])`)).toBe(true);
    }
    expect(sheet).toContain(`background-color:${template.background}`);
    expect(sheet.includes(".font-serif{font-weight")).toBe(templateLook(template)!.headingWeight !== 400);
  });

  it("uses only the template's colors and ones mixed from them", () => {
    const look = templateLook(templateById("craft"))!;
    const sheet = templateSheet(look);
    const hexes = new Set(sheet.match(/#[0-9A-F]{6}/gi) ?? []);
    const allowed = new Set([...Object.values(look.vars), "#2E3A87", "#9AA6F2", "#1E2766", "#BAC2F6", "#FFFFFF", "#15161C"]);
    for (const hex of hexes) expect(allowed.has(hex)).toBe(true);
  });
});
