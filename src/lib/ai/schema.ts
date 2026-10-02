import * as z from "zod";

// Wire schemas: what each provider is sent as the response schema, derived from the
// capability's full zod schema (z.toJSONSchema), which still validates every answer afterwards
// (json.ts). Constraints a dialect cannot take are removed from the wire schema and written into
// the property's description instead, so the model still sees them and zod still enforces them.
//
// "strict" (Groq, and NVIDIA for dev-only evals): Groq's strict json_schema mode
// (ai-research/groq/structured-outputs.md, read 2026-10-02) needs every property listed in
// `required`, `additionalProperties: false` on every object, and optional fields written as a
// union with null. Its documented subset is string, number, integer, boolean, object, array,
// enum, anyOf, $defs and $ref (plus `description`); every other keyword is removed.
//
// "gemini": the Interactions API's structured output subset (gemini-structured.txt, page
// updated 2026-09-23): type (null via a type array), title, description, properties, required,
// additionalProperties, enum, format (date-time, date, time only), minimum, maximum, items,
// prefixItems, minItems, maxItems, anyOf. minItems and maxItems are left out all the same (the
// spike's patch 01, see KEEP below): they go into the description as a hint. `$ref` and `$defs` are kept: the generateContent
// reference lists them; the Interactions page does not mention them either way (unconfirmed).
// Removed: $schema, pattern, minLength, maxLength, default, other formats and anything else.
//
// Both dialects turn `const` into a one-value `enum` and `oneOf` into `anyOf`, and refuse what
// they cannot express at all (records in strict mode, allOf, not, values with no type), with a
// SchemaError naming the path, so a capability's tests catch it before any provider does.
//
// Capability output schemas should use .nullable() rather than .optional() (03-capabilities.md).
// .optional() still works: strict mode sends the key as nullable, and json.ts drops the nulls
// the model wrote for optional keys (stripNullOptionals) before zod parses the answer. Inside a
// union of objects (z.union, z.discriminatedUnion, a nullable union) the value's branch is found
// by its discriminator (a const or enum key) when it has one; when several branches still fit,
// a null is dropped only if one of them does not require the key and none of them accepts null
// for it, which can never turn a value zod would accept into one it rejects.

export type JsonSchema = { [key: string]: unknown };
export type WireDialect = "strict" | "gemini";

export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchemaError";
  }
}

/** zod's JSON Schema for what the model must write (zod's input side: defaults are optional). */
export function jsonSchemaOf(schema: z.ZodType): JsonSchema {
  const cached = baseCache.get(schema);
  if (cached) return cached;
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "throw" }) as unknown as JsonSchema;
  baseCache.set(schema, json);
  return json;
}

/** The response schema to send to a provider of this dialect. Memoized per zod schema. */
export function wireSchema(schema: z.ZodType, dialect: WireDialect): JsonSchema {
  let byDialect = wireCache.get(schema);
  if (!byDialect) {
    byDialect = new Map();
    wireCache.set(schema, byDialect);
  }
  const cached = byDialect.get(dialect);
  if (cached) return cached;
  const base = jsonSchemaOf(schema);
  const wire = convert(base, dialect, "$", true);
  byDialect.set(dialect, wire);
  return wire;
}

const baseCache = new WeakMap<z.ZodType, JsonSchema>();
const wireCache = new WeakMap<z.ZodType, Map<WireDialect, JsonSchema>>();

// Keys copied as they are (after their values are converted where they hold schemas).
const KEEP: Record<WireDialect, ReadonlySet<string>> = {
  strict: new Set(["type", "description", "enum", "$ref"]),
  // minItems and maxItems are NOT sent to Gemini (spike 2026-10-03, patch 01): with them,
  // research_partner's schema (bounded arrays nested in bounded arrays, two 12-value enums) is
  // refused with "400 Request contains an invalid argument" by gemini-3.5-flash-lite and
  // gemini-3.8-flash; the same schema without them, or without its sources field, is accepted
  // (Google documents a 400 for schemas whose constraints have "too many states"). They become
  // description hints, as in strict mode, and zod still enforces them on the answer (json.ts),
  // so an answer with too many or too few items gets the one repair call instead of a 400.
  gemini: new Set(["type", "description", "title", "enum", "$ref"]),
};

// Keys no dialect can express: refused rather than silently weakened.
const REFUSED = ["allOf", "not", "if", "then", "else", "patternProperties", "dependentSchemas", "dependentRequired", "unevaluatedProperties", "unevaluatedItems", "contains"];

const GEMINI_FORMATS = new Set(["date-time", "date", "time"]);

// zod writes ±(2^53 - 1) as the bounds of every z.number().int(): noise, never a real limit.
function isSentinel(n: unknown): boolean {
  return typeof n === "number" && Math.abs(n) >= Number.MAX_SAFE_INTEGER;
}

function isObject(v: unknown): v is JsonSchema {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function typesOf(node: JsonSchema): string[] {
  const t = node.type;
  if (typeof t === "string") return [t];
  if (Array.isArray(t)) return t.filter((x): x is string => typeof x === "string");
  return [];
}

/** Whether a schema accepts null (a "null" type, a null branch, or null in an enum). */
export function allowsNull(node: unknown, root?: JsonSchema): boolean {
  if (!isObject(node)) return false;
  const resolved = root ? resolveRef(node, root) : node;
  if (!resolved) return false;
  if (typesOf(resolved).includes("null")) return true;
  if (Array.isArray(resolved.enum) && resolved.enum.includes(null)) return true;
  if ("const" in resolved && resolved.const === null) return true;
  for (const key of ["anyOf", "oneOf"] as const) {
    const branches = resolved[key];
    if (Array.isArray(branches) && branches.some((b) => allowsNull(b, root))) return true;
  }
  return false;
}

function resolveRef(node: JsonSchema, root: JsonSchema): JsonSchema | null {
  const ref = node.$ref;
  if (typeof ref !== "string") return node;
  if (ref === "#") return root;
  const match = /^#\/\$defs\/(.+)$/.exec(ref);
  const defs = root.$defs;
  if (match && isObject(defs) && isObject(defs[match[1]])) return defs[match[1]] as JsonSchema;
  return null;
}

function formatHint(format: string): string {
  switch (format) {
    case "date":
      return "a date written YYYY-MM-DD";
    case "date-time":
      return "an ISO 8601 date and time";
    case "time":
      return "a time written HH:MM:SS";
    case "email":
      return "an email address";
    case "uuid":
    case "guid":
      return "a UUID";
    case "uri":
    case "url":
      return "a URL";
    default:
      return `format ${format}`;
  }
}

function rangeHint(min: unknown, max: unknown, unit: string): string | null {
  const lo = typeof min === "number" && !isSentinel(min) ? min : null;
  const hi = typeof max === "number" && !isSentinel(max) ? max : null;
  const u = unit ? ` ${unit}` : "";
  if (lo !== null && hi !== null) return lo === hi ? `exactly ${lo}${u}` : `${lo} to ${hi}${u}`;
  if (lo !== null) return unit === "characters" && lo === 1 ? "not empty" : `at least ${lo}${u}`;
  if (hi !== null) return `at most ${hi}${u}`;
  return null;
}

function withHints(description: unknown, hints: string[]): string | undefined {
  const base = typeof description === "string" && description.trim() ? description.trim() : "";
  if (hints.length === 0) return base || undefined;
  const text = hints.join("; ");
  return base ? `${base} (${text})` : text.charAt(0).toUpperCase() + text.slice(1);
}

function convert(node: unknown, dialect: WireDialect, path: string, isRoot = false): JsonSchema {
  if (node === true || (isObject(node) && Object.keys(node).length === 0)) {
    throw new SchemaError(`${path}: a value with no type (z.any or z.unknown) cannot be sent as an AI response schema`);
  }
  if (!isObject(node)) throw new SchemaError(`${path}: expected a schema object`);
  for (const key of REFUSED) {
    if (key in node) throw new SchemaError(`${path}: "${key}" is not supported by AI response schemas`);
  }

  const out: JsonSchema = {};
  const hints: string[] = [];
  const keep = KEEP[dialect];
  const types = typesOf(node);

  for (const [key, value] of Object.entries(node)) {
    if (keep.has(key)) out[key] = value;
  }

  if ("const" in node) out.enum = [node.const];
  for (const key of ["anyOf", "oneOf"] as const) {
    const branches = node[key];
    if (Array.isArray(branches)) {
      const converted = branches.map((b, i) => convert(b, dialect, `${path}.${key}[${i}]`));
      out.anyOf = [...(Array.isArray(out.anyOf) ? (out.anyOf as JsonSchema[]) : []), ...converted];
    }
  }

  // Strings.
  if (typeof node.format === "string") {
    if (dialect === "gemini" && GEMINI_FORMATS.has(node.format)) out.format = node.format;
    else hints.push(formatHint(node.format));
  }
  const length = rangeHint(node.minLength, node.maxLength, "characters");
  if (length) hints.push(length);
  if (typeof node.pattern === "string" && typeof node.format !== "string" && node.pattern.length <= 60) {
    hints.push(`matching the pattern ${node.pattern}`);
  }

  // Numbers.
  if (dialect === "gemini") {
    if (typeof node.minimum === "number" && !isSentinel(node.minimum)) out.minimum = node.minimum;
    if (typeof node.maximum === "number" && !isSentinel(node.maximum)) out.maximum = node.maximum;
  } else {
    const range = rangeHint(node.minimum, node.maximum, "");
    if (range) hints.push(range);
  }
  if (typeof node.exclusiveMinimum === "number") hints.push(`greater than ${node.exclusiveMinimum}`);
  if (typeof node.exclusiveMaximum === "number") hints.push(`less than ${node.exclusiveMaximum}`);
  if (typeof node.multipleOf === "number") hints.push(`a multiple of ${node.multipleOf}`);

  // Arrays.
  if (node.items !== undefined && node.items !== false) {
    out.items = convert(node.items, dialect, `${path}[]`);
  }
  if (Array.isArray(node.prefixItems)) {
    const tuple = node.prefixItems.map((s, i) => convert(s, dialect, `${path}[${i}]`));
    if (dialect === "gemini") {
      out.prefixItems = tuple;
    } else {
      // Strict mode has no tuples: any of the tuple's member types, in the order the hint gives.
      const unique = [...new Map(tuple.map((s) => [JSON.stringify(s), s])).values()];
      out.items = unique.length === 1 ? unique[0] : { anyOf: unique };
      hints.push(`exactly ${tuple.length} items, in order`);
    }
  }
  // Both dialects: array sizes as a hint ("At most 8 items"); neither sends minItems or maxItems.
  const items = rangeHint(node.minItems, node.maxItems, "items");
  if (items && !Array.isArray(node.prefixItems)) hints.push(items);
  if (node.uniqueItems === true) hints.push("no duplicates");

  // Objects.
  const isObjectNode = types.includes("object") || isObject(node.properties);
  if (isObjectNode) {
    const props = isObject(node.properties) ? node.properties : {};
    const required = new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
    const outProps: JsonSchema = {};
    for (const [name, schema] of Object.entries(props)) {
      let converted = convert(schema, dialect, `${path}.${name}`);
      if (dialect === "strict" && !required.has(name) && !allowsNull(converted)) {
        converted = nullable(converted);
      }
      outProps[name] = converted;
    }
    out.properties = outProps;
    if (dialect === "strict") {
      out.required = Object.keys(outProps);
      if (isObject(node.additionalProperties)) {
        throw new SchemaError(`${path}: records (z.record) cannot be sent in strict mode; use an array of { key, value } objects`);
      }
      out.additionalProperties = false;
    } else {
      if (required.size > 0) out.required = [...required];
      if (typeof node.additionalProperties === "boolean") out.additionalProperties = node.additionalProperties;
      else if (isObject(node.additionalProperties)) {
        out.additionalProperties = convert(node.additionalProperties, dialect, `${path}{}`);
      }
    }
  }

  if (isRoot && isObject(node.$defs)) {
    const defs: JsonSchema = {};
    for (const [name, schema] of Object.entries(node.$defs)) {
      defs[name] = convert(schema, dialect, `$defs.${name}`);
    }
    out.$defs = defs;
  }

  const description = withHints(node.description, hints);
  if (description) out.description = description;
  else delete out.description;

  const typed = types.length > 0 || "enum" in out || "anyOf" in out || "$ref" in out || isObjectNode;
  if (!typed) {
    throw new SchemaError(`${path}: a value with no type (z.any or z.unknown) cannot be sent as an AI response schema`);
  }
  return out;
}

/** The same schema, also accepting null (strict mode's way of writing an optional key). */
function nullable(schema: JsonSchema): JsonSchema {
  const t = schema.type;
  if (typeof t === "string" && !("enum" in schema) && !("anyOf" in schema)) {
    return { ...schema, type: [t, "null"] };
  }
  return { anyOf: [schema, { type: "null" }] };
}

/**
 * Removes the nulls a strict-mode model wrote for keys that are optional but not nullable in
 * the zod schema, so `.optional()` fields parse. Walks the value alongside zod's JSON Schema
 * (jsonSchemaOf); returns a new value and never touches keys that may be null.
 */
export function stripNullOptionals(value: unknown, schema: JsonSchema): unknown {
  return strip(value, schema, schema);
}

/** A union's branches, $refs resolved and nested unions flattened (zod nests one for .nullable()). */
function unionBranches(node: JsonSchema, root: JsonSchema, depth = 0): JsonSchema[] | null {
  const raw = Array.isArray(node.anyOf) ? node.anyOf : Array.isArray(node.oneOf) ? node.oneOf : null;
  if (!raw) return null;
  const out: JsonSchema[] = [];
  for (const branch of raw) {
    const r = isObject(branch) ? resolveRef(branch, root) : null;
    if (!r) continue;
    const nested = depth < 8 ? unionBranches(r, root, depth + 1) : null;
    if (nested) out.push(...nested);
    else out.push(r);
  }
  return out;
}

function propsOf(node: JsonSchema): JsonSchema {
  return isObject(node.properties) ? node.properties : {};
}

function requiredOf(node: JsonSchema): Set<string> {
  return new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
}

/** The values a property allows when it is a plain const or enum (a discriminator), else null. */
function fixedValues(node: unknown, root: JsonSchema): unknown[] | null {
  const r = isObject(node) ? resolveRef(node, root) : null;
  if (!r) return null;
  if ("const" in r) return [r.const];
  return Array.isArray(r.enum) ? r.enum : null;
}

/** Strips an object against several object branches that all fit its shape. */
function stripObjectUnion(value: JsonSchema, branches: JsonSchema[], root: JsonSchema): unknown {
  // Narrow by discriminators: a branch is out when a key the value has is fixed to other values.
  const fits = branches.filter((b) =>
    Object.entries(propsOf(b)).every(([key, schema]) => {
      const v = value[key];
      if (v === undefined || v === null) return true;
      const fixed = fixedValues(schema, root);
      return fixed === null || fixed.includes(v);
    }),
  );
  const pool = fits.length > 0 ? fits : branches;
  if (pool.length === 1) return strip(value, pool[0], root);

  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    const holders = pool.filter((b) => key in propsOf(b));
    const schemas = holders.map((b) => propsOf(b)[key]);
    if (v === null) {
      // Safe to drop: no branch accepts the null anyway, and one (optional key, or no such key)
      // accepts the value without it. Required everywhere: kept, for zod to report.
      const notRequiredSomewhere = pool.some((b) => !requiredOf(b).has(key));
      const nullSomewhere = schemas.some((s) => allowsNull(s, root));
      if (notRequiredSomewhere && !nullSomewhere) continue;
      out[key] = v;
      continue;
    }
    out[key] = schemas.length === 0 ? v : strip(v, schemas.length === 1 ? schemas[0] : { anyOf: schemas }, root);
  }
  return out;
}

function strip(value: unknown, node: unknown, root: JsonSchema): unknown {
  if (!isObject(node)) return value;
  const resolved = resolveRef(node, root);
  if (!resolved) return value;

  // Unions: the branches that match the value's shape; one is followed as it is, several are
  // narrowed by discriminator or merged (stripObjectUnion), array branches by their items.
  const branches = unionBranches(resolved, root);
  if (branches) {
    const shape = Array.isArray(value) ? "array" : isObject(value) ? "object" : null;
    if (!shape) return value;
    const matching = branches.filter((r) => typesOf(r).includes(shape) || (shape === "object" && isObject(r.properties)));
    if (matching.length === 0) return value;
    if (matching.length === 1) return strip(value, matching[0], root);
    if (shape === "object") return stripObjectUnion(value as JsonSchema, matching, root);
    const items = matching.map((b) => b.items).filter(isObject);
    if (items.length === 0) return value;
    const itemNode = items.length === 1 ? items[0] : { anyOf: items };
    return (value as unknown[]).map((v) => strip(v, itemNode, root));
  }

  if (Array.isArray(value)) {
    const items = resolved.items;
    return isObject(items) ? value.map((v) => strip(v, items, root)) : value;
  }
  if (isObject(value)) {
    const props = propsOf(resolved);
    const required = requiredOf(resolved);
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      const propSchema = props[key];
      if (v === null && !required.has(key) && propSchema !== undefined && !allowsNull(propSchema, root)) continue;
      out[key] = propSchema === undefined ? v : strip(v, propSchema, root);
    }
    return out;
  }
  return value;
}
