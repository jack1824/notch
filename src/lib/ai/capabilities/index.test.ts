import { describe, expect, it } from "vitest";
import * as z from "zod";
import { rangeCriticInput as planToCriticInput, sampleRangeLooks } from "@/lib/range";
import { DATA_TAG, buildSystemPrompt, neutralizeDelimiters, PRINCIPLES, wrapData } from "../principles";
import { wireSchema } from "../schema";
import type { CapabilityDef, CapabilityId, StudentContext } from "../types";
import { aditiContext, goldenCase, kabirContext, PASSAGES, passages } from "../eval";
import { CAPABILITIES, CAPABILITY_LABELS, capability, mockJuryFeedback, N3_CAPABILITIES } from ".";
import { COMMON_RULES } from "./shared";

// What every capability must do whatever its task: the contract with the pipeline (run.ts),
// the schemas the providers' strict modes accept, the principles in the system prompt, and
// parts laid out as material first and the request last.

type Def = CapabilityDef<unknown, unknown>;

/** A valid input and context for each definition (the golden fixtures, plus N4 samples). */
function samples(): { name: string; def: Def; input: unknown; ctx: StudentContext }[] {
  const fromCase = (id: string) => {
    const f = goldenCase(id).fixture!;
    return { input: f.input as unknown, ctx: f.ctx };
  };
  const as = (def: unknown) => def as Def;
  return [
    { name: "writing", def: as(CAPABILITIES.writing), ...fromCase("wr01") },
    { name: "brief_decoder", def: as(CAPABILITIES.brief_decoder), ...fromCase("bd01") },
    { name: "mock_jury", def: as(CAPABILITIES.mock_jury), ...fromCase("mj01") },
    { name: "mock_jury feedback", def: as(mockJuryFeedback), ...fromCase("jf01") },
    { name: "research_partner ask", def: as(CAPABILITIES.research_partner), ...fromCase("ra01") },
    { name: "research_partner themes", def: as(CAPABILITIES.research_partner), ...fromCase("rt03") },
    {
      name: "provocations",
      def: as(CAPABILITIES.provocations),
      input: { stage: { key: "mood", label: "Mood and color" }, palette: ["Madder red", "Laterite"] },
      ctx: aditiContext(),
    },
    { name: "range_critic", def: as(CAPABILITIES.range_critic), input: planToCriticInput(sampleRangeLooks()), ctx: kabirContext() },
    {
      name: "technical_checker",
      def: as(CAPABILITIES.technical_checker),
      input: {
        subject: "repeat",
        data: { layout: "half_drop", tile_w_cm: 28, dpi: 300 },
        rules: [{ id: "fabric_width", status: "warning", title: "Fits 44 inch fabric", message: "A 28 cm tile leaves a 0.6 cm sliver on 112 cm." }],
      },
      ctx: aditiContext(),
    },
    {
      name: "palette_suggestions",
      def: as(CAPABILITIES.palette_suggestions),
      input: {
        references: [
          { id: "ref-1", title: "Laterite wall", colors: [{ name: "Laterite", hex: "#9A4A26" }, { name: "Indigo", hex: "#2E3A87" }] },
        ],
      },
      ctx: aditiContext(),
    },
  ];
}

describe("the capability registry", () => {
  it("has a definition for every capability id, under its own id", () => {
    const ids: CapabilityId[] = [
      "brief_decoder",
      "research_partner",
      "provocations",
      "range_critic",
      "technical_checker",
      "writing",
      "mock_jury",
      "palette_suggestions",
    ];
    for (const id of ids) {
      expect(CAPABILITIES[id].id).toBe(id);
      expect(capability(id)).toBe(CAPABILITIES[id]);
      expect(CAPABILITY_LABELS[id]).toMatch(/^[A-Z][a-z ]+$/);
    }
    expect(Object.keys(CAPABILITIES).sort()).toEqual([...ids].sort());
    expect(mockJuryFeedback.id).toBe("mock_jury");
    expect(N3_CAPABILITIES).toEqual(["writing", "brief_decoder", "mock_jury", "research_partner"]);
  });

  it("reads pictures only in the range critic and the technical checker, with sane limits", () => {
    const vision = new Set(["range_critic", "technical_checker"]);
    for (const { name, def } of samples()) {
      if (vision.has(name)) {
        expect(def.needs.vision, name).toBe(true);
        expect(def.needs.maxImages, name).toBeGreaterThan(0);
        expect(def.needs.maxImages, name).toBeLessThanOrEqual(12);
      } else {
        expect(def.needs, name).toEqual({ vision: false, maxImages: 0 });
      }
      expect(def.promptVersion, name).toBeGreaterThanOrEqual(1);
      expect(def.maxOutputTokens, name).toBeGreaterThanOrEqual(1_000);
      expect(def.temperature, name).toBeGreaterThanOrEqual(0);
      expect(def.temperature, name).toBeLessThanOrEqual(1);
      expect(["low", "medium", "high"]).toContain(def.reasoning);
    }
  });
});

/** Every object node of a JSON schema, with its path. */
function objects(node: unknown, path = "$"): { path: string; node: Record<string, unknown> }[] {
  if (!node || typeof node !== "object") return [];
  const record = node as Record<string, unknown>;
  const here = record.type === "object" ? [{ path, node: record }] : [];
  return [
    ...here,
    ...Object.entries(record).flatMap(([key, value]) =>
      Array.isArray(value) ? value.flatMap((entry, i) => objects(entry, `${path}.${key}[${i}]`)) : objects(value, `${path}.${key}`),
    ),
  ];
}

describe("output schemas", () => {
  for (const { name, def } of samples()) {
    it(`${name}: every key required and closed, as strict mode needs`, () => {
      const json = z.toJSONSchema(def.output);
      for (const { path, node } of objects(json)) {
        const keys = Object.keys((node.properties as Record<string, unknown>) ?? {});
        expect(node.required, path).toEqual(keys);
        expect(node.additionalProperties, path).toBe(false);
      }
    });

    it(`${name}: converts to both providers' wire schemas`, () => {
      expect(() => wireSchema(def.output, "strict")).not.toThrow();
      expect(() => wireSchema(def.output, "gemini")).not.toThrow();
    });
  }
});

describe("the system prompt", () => {
  for (const { name, def, input, ctx } of samples()) {
    it(`${name}: has the six principles verbatim, then the capability's rules`, () => {
      const { instructions } = def.build(def.input.parse(input), ctx);
      const system = buildSystemPrompt(instructions);
      for (const principle of PRINCIPLES) expect(system).toContain(principle);
      expect(system).toContain(COMMON_RULES);
      expect(system.indexOf(PRINCIPLES[5])).toBeLessThan(system.indexOf(COMMON_RULES));
    });
  }

  it("keeps the instructions the same whatever the student sends, so providers can cache them", () => {
    for (const { name, def, input, ctx } of samples()) {
      const a = def.build(def.input.parse(input), ctx).instructions;
      const b = def.build(def.input.parse(input), { ...ctx, today: "2027-01-05", items: [], passages: passages(PASSAGES.khadi), project: null }).instructions;
      expect(a, name).toBe(b);
    }
  });
});

describe("the parts", () => {
  for (const { name, def, input, ctx } of samples()) {
    it(`${name}: material first, the request last, each one JSON object`, () => {
      const { parts } = def.build(def.input.parse(input), ctx);
      expect(parts.every((part) => part.kind === "text")).toBe(true);
      const keys = parts.map((part) => Object.keys(JSON.parse((part as { text: string }).text)));
      expect(keys.every((k) => k.length === 1)).toBe(true);
      expect(keys[0]).toEqual(["material"]);
      expect(keys.at(-1)).toEqual(["request"]);
      const middle = keys.slice(1, -1).flat();
      expect(middle).toEqual(ctx.passages.length > 0 && name.startsWith("research") ? ["sources"] : []);
    });

    it(`${name}: survives run.ts's data wrapping unchanged`, () => {
      for (const part of def.build(def.input.parse(input), ctx).parts) {
        const text = (part as { text: string }).text;
        expect(neutralizeDelimiters(text)).toBe(text);
        expect(wrapData(text)).toBe(`<${DATA_TAG}>\n${text}\n</${DATA_TAG}>`);
        expect(text).not.toMatch(/[<>]/);
      }
    });
  }

  it("sends research passages without their links", () => {
    const { input, ctx } = goldenCase("ra01").fixture!;
    const parts = CAPABILITIES.research_partner.build(CAPABILITIES.research_partner.input.parse(input), ctx).parts;
    const sources = JSON.parse((parts[1] as { text: string }).text).sources;
    expect(sources.map((s: { id: string }) => s.id)).toEqual(["S1", "S2"]);
    expect((parts[1] as { text: string }).text).not.toContain("example.org");
  });
});

describe("fields code fills in", () => {
  it("never fail an answer, whatever the model writes in them", () => {
    const research = CAPABILITIES.research_partner.output.parse({
      claims: [],
      not_found: [{ question: "q" }],
      themes: [],
      outliers: [],
      from_your_references: [],
      follow_up_questions: [],
      sources: [{ url: "https://invented.example", title: 3 }],
    });
    expect(research.sources).toEqual([]);
    const milestone = { week_from: 1, week_to: 1, task: "Visit", stage: null, starts_on: "TBD", ends_on: "next week" };
    const brief = CAPABILITIES.brief_decoder.output.parse({
      requirements: [],
      deliverables: [],
      constraints: [],
      questions_for_faculty: [],
      dates_in_brief: [],
      milestones: [milestone],
      checklist_additions: [],
      unreadable: null,
    });
    expect(brief.milestones[0]).toMatchObject({ starts_on: null, ends_on: null });
    expect(CAPABILITIES.technical_checker.output.parse({ explanations: [], extra_issues: [], issues: "none" }).issues).toEqual([]);
  });
});
