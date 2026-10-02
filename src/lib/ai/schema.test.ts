import { describe, expect, it } from "vitest";
import * as z from "zod";
import { allowsNull, jsonSchemaOf, SchemaError, stripNullOptionals, wireSchema, type JsonSchema } from "./schema";

// Capability-like output schemas, after ai-research/03-capabilities.md.
const STAGE = z.enum(["brief", "research", "mood", "motif", "repeats", "sampling", "application", "final"]);

const briefDecoder = z.object({
  requirements: z.array(z.string().max(300)).max(12),
  deliverables: z
    .array(z.object({ text: z.string().min(1).max(200), count: z.number().int().min(1).nullable(), unit: z.string().nullable() }))
    .max(12),
  constraints: z.array(z.string()).max(10),
  questions_for_faculty: z.array(z.string()).max(8),
  dates_in_brief: z
    .array(z.object({ label: z.string(), as_written: z.string(), date: z.iso.date().nullable() }))
    .max(6),
  milestones: z
    .array(z.object({ week_from: z.number().int().min(0), week_to: z.number().int().min(0), task: z.string(), stage: STAGE.nullable() }))
    .max(12),
  unreadable: z.string().nullable(),
});

const writing = z.object({
  draft: z.string().min(1).max(2500).describe("The draft, in the student's voice"),
  based_on: z
    .array(z.object({ kind: z.enum(["stage", "item", "profile", "project"]), ref: z.string(), quote: z.string() }))
    .min(1)
    .max(10),
  gaps: z.array(z.string()).max(4),
  placeholders_kept: z.array(z.string()),
});

const mockJury = z.object({
  questions: z
    .array(
      z.object({
        level: z.enum(["warm_up", "core", "hard"]),
        text: z.string(),
        covers: z.string(),
        grounded_in: z.array(z.string()).max(4),
      }),
    )
    .min(8)
    .max(12),
});

const researchAsk = z.object({
  claims: z.array(z.object({ text: z.string(), source_id: z.enum(["S1", "S2", "S3"]), quote: z.string() })).max(8),
  not_found: z.array(z.object({ question: z.string() })),
  confidence: z.enum(["sourced", "partly_sourced", "not_sure"]),
  from_your_references: z.array(z.object({ item_id: z.string(), why: z.string().max(300) })).max(6),
  follow_ups: z.array(z.string()).max(4),
});

const rangeCritic = z.object({
  observations: z
    .array(
      z.object({
        area: z.enum(["cohesion", "gaps", "color", "proportion", "silhouette", "fabric", "other"]),
        area_label: z.string().nullable(),
        finding: z.string(),
        looks: z.array(z.number().int().min(1).max(18)),
        question: z.string(),
      }),
    )
    .min(3)
    .max(6),
});

// Optional and defaulted fields, a literal, a tuple and a pattern: what a careless schema has.
const loose = z.object({
  kind: z.literal("palette"),
  name: z.string().regex(/^[A-Z][a-z]+$/),
  hex: z.string().regex(/^#[0-9a-f]{6}$/),
  note: z.string().optional(),
  tags: z.array(z.string()).default([]),
  size: z.tuple([z.number(), z.number()]),
  contact: z.email().nullable(),
});

const ALL = { briefDecoder, writing, mockJury, researchAsk, rangeCritic, loose };

/** Every schema node in a wire schema, with its path. */
function walk(node: unknown, path = "$", out: [string, JsonSchema][] = []): [string, JsonSchema][] {
  if (!node || typeof node !== "object" || Array.isArray(node)) return out;
  const n = node as JsonSchema;
  out.push([path, n]);
  for (const [key, value] of Object.entries(n)) {
    if (key === "properties" || key === "$defs") {
      for (const [name, child] of Object.entries(value as JsonSchema)) walk(child, `${path}.${name}`, out);
    } else if (key === "items" || key === "additionalProperties") {
      walk(value, `${path}[]`, out);
    } else if (key === "anyOf" || key === "prefixItems") {
      (value as unknown[]).forEach((child, i) => walk(child, `${path}.${key}${i}`, out));
    }
  }
  return out;
}

const STRICT_ALLOWED = new Set(["type", "description", "enum", "$ref", "$defs", "properties", "required", "additionalProperties", "items", "anyOf"]);
const GEMINI_FORBIDDEN = ["$schema", "pattern", "minLength", "maxLength", "minItems", "maxItems", "default", "const", "oneOf", "propertyNames", "exclusiveMinimum", "exclusiveMaximum"];

describe("wireSchema, strict (Groq)", () => {
  for (const [name, schema] of Object.entries(ALL)) {
    it(`${name}: every object closed and fully required, only supported keywords`, () => {
      const wire = wireSchema(schema, "strict");
      for (const [path, node] of walk(wire)) {
        for (const key of Object.keys(node)) {
          expect(STRICT_ALLOWED.has(key), `${path} has "${key}"`).toBe(true);
        }
        if (node.properties) {
          expect(node.additionalProperties, `${path} additionalProperties`).toBe(false);
          expect([...(node.required as string[])].sort(), `${path} required`).toEqual(Object.keys(node.properties as object).sort());
        }
      }
    });
  }

  it("writes optional and defaulted keys as nullable, and keeps nullable ones as they are", () => {
    const wire = wireSchema(loose, "strict") as { properties: Record<string, JsonSchema> };
    expect(wire.properties.note.type).toEqual(["string", "null"]);
    expect(allowsNull(wire.properties.tags)).toBe(true);
    expect(allowsNull(wire.properties.contact)).toBe(true);
    expect(allowsNull(wire.properties.name)).toBe(false);
  });

  it("turns a literal into a one-value enum and a tuple into a hinted array", () => {
    const wire = wireSchema(loose, "strict") as { properties: Record<string, JsonSchema> };
    expect(wire.properties.kind).toEqual({ type: "string", enum: ["palette"] });
    expect(wire.properties.size).toEqual({ type: "array", items: { type: "number" }, description: "Exactly 2 items, in order" });
  });

  it("moves the constraints it cannot send into the description", () => {
    const wire = wireSchema(writing, "strict") as { properties: Record<string, JsonSchema> };
    expect(wire.properties.draft.description).toBe("The draft, in the student's voice (1 to 2500 characters)");
    expect(wire.properties.based_on.description).toBe("1 to 10 items");
    const jury = wireSchema(mockJury, "strict") as { properties: Record<string, JsonSchema> };
    expect(jury.properties.questions.description).toBe("8 to 12 items");
    const brief = wireSchema(briefDecoder, "strict") as { properties: Record<string, { items: { properties: Record<string, JsonSchema> } }> };
    const date = brief.properties.dates_in_brief.items.properties.date;
    expect(JSON.stringify(date)).toContain("A date written YYYY-MM-DD");
    const looseWire = wireSchema(loose, "strict") as { properties: Record<string, JsonSchema> };
    expect(looseWire.properties.hex.description).toBe("Matching the pattern ^#[0-9a-f]{6}$");
  });

  it("drops zod's ±2^53 integer bounds without a hint, keeps real ones as hints", () => {
    const wire = wireSchema(rangeCritic, "strict");
    const text = JSON.stringify(wire);
    expect(text).not.toContain("9007199254740991");
    expect(text).toContain("1 to 18");
  });

  it("pins the exact strict shape of a small schema", () => {
    const small = z.object({
      level: z.enum(["warm_up", "core", "hard"]),
      covers: z.string().max(200),
      likely_follow_up: z.string().nullable(),
    });
    expect(wireSchema(small, "strict")).toEqual({
      type: "object",
      properties: {
        level: { type: "string", enum: ["warm_up", "core", "hard"] },
        covers: { type: "string", description: "At most 200 characters" },
        likely_follow_up: { type: ["string", "null"] },
      },
      required: ["level", "covers", "likely_follow_up"],
      additionalProperties: false,
    });
  });

  it("refuses records, untyped values and unions it cannot express", () => {
    expect(() => wireSchema(z.object({ counts: z.record(z.string(), z.number()) }), "strict")).toThrow(SchemaError);
    expect(() => wireSchema(z.object({ anything: z.unknown() }), "strict")).toThrow(/no type/);
    expect(() => wireSchema(z.object({ anything: z.any() }), "gemini")).toThrow(SchemaError);
  });

  it("converts recursive schemas through $defs", () => {
    const Node: z.ZodType<{ name: string; children: unknown[] | null }> = z.object({
      name: z.string(),
      get children() {
        return z.array(Node).nullable();
      },
    });
    const wire = wireSchema(z.object({ tree: Node }), "strict");
    const defs = wire.$defs as Record<string, JsonSchema>;
    const [def] = Object.values(defs);
    expect(def.additionalProperties).toBe(false);
    expect(def.required).toEqual(["name", "children"]);
    expect(JSON.stringify(wire)).toContain('"$ref":"#/$defs/');
  });

  it("is memoized per schema and dialect", () => {
    expect(wireSchema(writing, "strict")).toBe(wireSchema(writing, "strict"));
    expect(wireSchema(writing, "gemini")).not.toBe(wireSchema(writing, "strict"));
  });
});

describe("wireSchema, gemini", () => {
  for (const [name, schema] of Object.entries(ALL)) {
    it(`${name}: none of the keywords Gemini's subset leaves out`, () => {
      const wire = wireSchema(schema, "gemini");
      for (const [path, node] of walk(wire)) {
        for (const key of GEMINI_FORBIDDEN) expect(key in node, `${path} has "${key}"`).toBe(false);
        if (typeof node.format === "string") expect(["date-time", "date", "time"]).toContain(node.format);
      }
    });
  }

  it("keeps what Gemini supports: real number bounds, required, date formats, enums", () => {
    const jury = wireSchema(mockJury, "gemini") as { properties: Record<string, JsonSchema> };
    // Array bounds are a hint, never sent (spike 2026-10-03: they made Gemini refuse research_partner).
    expect(jury.properties.questions.minItems).toBeUndefined();
    expect(jury.properties.questions.maxItems).toBeUndefined();
    expect(jury.properties.questions.description).toContain("8 to 12 items");
    const range = wireSchema(rangeCritic, "gemini") as { properties: { observations: { items: { properties: Record<string, { items: JsonSchema }> } } } };
    expect(range.properties.observations.items.properties.looks.items).toEqual({ type: "integer", minimum: 1, maximum: 18 });
    const brief = wireSchema(briefDecoder, "gemini") as {
      properties: Record<string, { items: { properties: Record<string, JsonSchema> } }>;
      required: string[];
    };
    expect(JSON.stringify(brief.properties.dates_in_brief.items.properties.date)).toContain('"format":"date"');
    expect(brief.required).toContain("unreadable");
  });

  it("leaves optional keys optional rather than nullable", () => {
    const wire = wireSchema(loose, "gemini") as { properties: Record<string, JsonSchema>; required: string[] };
    expect(wire.required).not.toContain("note");
    expect(wire.properties.note).toEqual({ type: "string" });
  });

  it("keeps tuples as prefixItems and drops other string formats with a hint", () => {
    const wire = wireSchema(loose, "gemini") as { properties: Record<string, JsonSchema> };
    expect(wire.properties.size.prefixItems).toEqual([{ type: "number" }, { type: "number" }]);
    expect(JSON.stringify(wire.properties.contact)).toContain("An email address");
    expect(JSON.stringify(wire.properties.contact)).not.toContain('"format"');
    expect(wire.properties.name.description).toBe("Matching the pattern ^[A-Z][a-z]+$");
  });

  it("keeps records as an additionalProperties schema", () => {
    const wire = wireSchema(z.object({ counts: z.record(z.string(), z.number()) }), "gemini") as { properties: Record<string, JsonSchema> };
    expect(wire.properties.counts).toEqual({ type: "object", properties: {}, additionalProperties: { type: "number" } });
  });
});

describe("stripNullOptionals", () => {
  it("drops nulls a strict model wrote for optional keys, at any depth, and keeps real nulls", () => {
    const schema = z.object({
      title: z.string(),
      note: z.string().optional(),
      due: z.string().nullable(),
      items: z.array(z.object({ id: z.string(), why: z.string().optional() })),
    });
    const value = { title: "A", note: null, due: null, items: [{ id: "x", why: null }, { id: "y", why: "kept" }] };
    expect(stripNullOptionals(value, jsonSchemaOf(schema))).toEqual({
      title: "A",
      due: null,
      items: [{ id: "x" }, { id: "y", why: "kept" }],
    });
    expect(schema.safeParse(stripNullOptionals(value, jsonSchemaOf(schema))).success).toBe(true);
  });

  it("leaves a null on a required key for zod to report", () => {
    const schema = z.object({ title: z.string() });
    expect(stripNullOptionals({ title: null }, jsonSchemaOf(schema))).toEqual({ title: null });
  });

  it("follows the object branch of a nullable object", () => {
    const schema = z.object({ meta: z.object({ hint: z.string().optional() }).nullable() });
    expect(stripNullOptionals({ meta: { hint: null } }, jsonSchemaOf(schema))).toEqual({ meta: {} });
    expect(stripNullOptionals({ meta: null }, jsonSchemaOf(schema))).toEqual({ meta: null });
  });
});

// What a strict-mode model must write for every optional key inside a union (the key is required
// and string|null on the wire), and what zod must then accept.
describe("stripNullOptionals inside unions", () => {
  const strictNulls = (schema: z.ZodType, value: unknown) => {
    const cleaned = stripNullOptionals(value, jsonSchemaOf(schema));
    return { cleaned, parsed: schema.safeParse(cleaned) };
  };

  it("picks a discriminated union's branch by its discriminator", () => {
    const schema = z.object({
      items: z.array(
        z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("q"), text: z.string(), note: z.string().optional() }),
          z.object({ kind: z.literal("c"), text: z.string(), note: z.string().optional(), level: z.enum(["low", "high"]).optional() }),
        ]),
      ),
    });
    // The strict wire schema really does force the key, as string|null.
    const wire = wireSchema(schema, "strict") as { properties: { items: { items: { anyOf: { properties: Record<string, unknown>; required: string[] }[] } } } };
    for (const branch of wire.properties.items.items.anyOf) {
      expect(branch.required).toContain("note");
      expect(branch.properties.note).toEqual({ type: ["string", "null"] });
    }
    const value = { items: [{ kind: "q", text: "a", note: null }, { kind: "c", text: "b", note: "kept", level: null }] };
    const { cleaned, parsed } = strictNulls(schema, value);
    expect(cleaned).toEqual({ items: [{ kind: "q", text: "a" }, { kind: "c", text: "b", note: "kept" }] });
    expect(parsed.success).toBe(true);
  });

  it("merges a plain union of objects: drops a null only where no branch takes null and one can do without it", () => {
    const schema = z.object({
      a: z.union([z.object({ x: z.string(), y: z.string().optional() }), z.object({ z: z.number(), y: z.string().optional() })]),
    });
    const { cleaned, parsed } = strictNulls(schema, { a: { x: "1", y: null, z: null } });
    expect(cleaned).toEqual({ a: { x: "1" } });
    expect(parsed.success).toBe(true);

    // A branch that takes null for the key keeps it.
    const mixed = z.object({ a: z.union([z.object({ x: z.string(), y: z.string().nullable() }), z.object({ z: z.number(), y: z.string().optional() })]) });
    expect(strictNulls(mixed, { a: { x: "1", y: null } })).toMatchObject({ cleaned: { a: { x: "1", y: null } }, parsed: { success: true } });

    // Required in every branch that fits: kept, for zod to report.
    const both = z.object({ a: z.union([z.object({ x: z.string(), t: z.string() }), z.object({ z: z.number(), t: z.string() })]) });
    expect(strictNulls(both, { a: { x: "1", t: null } }).cleaned).toEqual({ a: { x: "1", t: null } });
  });

  it("looks through the nested union zod writes for a nullable union", () => {
    const schema = z.object({
      a: z.union([z.object({ x: z.string(), y: z.string().optional() }), z.object({ z: z.number(), y: z.string().optional() })]).nullable(),
    });
    expect(strictNulls(schema, { a: { z: 2, y: null } })).toMatchObject({ cleaned: { a: { z: 2 } }, parsed: { success: true } });
    expect(strictNulls(schema, { a: null })).toMatchObject({ cleaned: { a: null }, parsed: { success: true } });
  });

  it("does not let a null on another key rule a branch out", () => {
    const schema = z.object({
      v: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("a"), size: z.enum(["s", "m"]).optional() }),
        z.object({ kind: z.literal("b"), size: z.enum(["l"]).optional() }),
      ]),
    });
    expect(strictNulls(schema, { v: { kind: "a", size: null } })).toMatchObject({ cleaned: { v: { kind: "a" } }, parsed: { success: true } });
  });

  it("strips inside a union of arrays", () => {
    const schema = z.object({
      list: z.union([z.array(z.object({ id: z.string(), why: z.string().optional() })), z.array(z.object({ n: z.number(), why: z.string().optional() }))]),
    });
    expect(strictNulls(schema, { list: [{ id: "x", why: null }] })).toMatchObject({ cleaned: { list: [{ id: "x" }] }, parsed: { success: true } });
  });
});
