import { beforeEach, describe, expect, it } from "vitest";
import { paletteSuggestions, type PaletteSuggestionsOutput } from "../ai/capabilities/palette-suggestions";
import { rangeCritic } from "../ai/capabilities/range-critic";
import { technicalChecker } from "../ai/capabilities/technical-checker";
import { loggedCapability } from "../ai/types";
import { studentOf } from "../data/studio";
import { pngChunk, PNG_SIGNATURE } from "../png";
import { createStudent } from "../store/edits-profile";
import { createProject, type EditContext } from "../store/edits";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import type { Profile, TechPack } from "../types";
import { assistantScope, studentContext } from "./context";
import { NeedsInput } from "./inputs";
import { logAiAction } from "../store/edits-ai";
import { EditError } from "../store/edits";
import { addAssistantNote } from "./stage-notes";
import { stripPicture } from "./strip";
import { techPackRules } from "./tech-pack-rules";
import { paletteSuggestionsInputFor, rangeCriticInputFor, technicalCheckInputFor } from "./tool-inputs";

// The tool capabilities' server side on a fresh seed and a brand-new student: what the Range
// Critic, the technical checker and the palette chore are given from the store, the tech
// pack's own checks, pictures stripped of their metadata, and chores logged as "chore".

let t: Tables;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `row-${++ids}` };
const NOW = new Date(ctx.now);

/** A student with nothing yet, and one project. */
function freshStudent(): { owner: Profile; projectId: string } {
  const owner = createStudent(t, { fullName: "Test Student", discipline: "fashion_design" }, ctx);
  const project = createProject(t, owner, { title: "A new range", color: "#2E3A87" }, ctx);
  return { owner, projectId: project.id };
}

beforeEach(() => {
  t = buildSeed();
});

describe("range critic input", () => {
  it("refuses an empty plan before any call", () => {
    const { owner, projectId } = freshStudent();
    expect(() => rangeCriticInputFor(assistantScope(t, owner, projectId, null), null)).toThrow(NeedsInput);
  });

  it("reads any student's saved plan, with only their own sketches as pictures", () => {
    const { owner, projectId } = freshStudent();
    t.range_plans.push({
      owner_id: owner.id,
      project_id: projectId,
      updated_at: ctx.now,
      looks: [
        {
          name: null,
          cells: {
            top: { sketch_item_id: "someone-elses", category: "Kurta", length: "knee", color: { name: "Indigo", hex: "#2E3A87" }, fabric: "Khadi", material_id: null },
            bottom: null,
            dress: null,
            outerwear: null,
            accessory: null,
          },
        },
      ],
    });
    const { input, pictureIds } = rangeCriticInputFor(assistantScope(t, owner, projectId, null), "  is it too quiet?  ");
    expect(input.looks).toHaveLength(1);
    expect(input.request).toBe("is it too quiet?");
    expect(pictureIds).toEqual([]);
    expect(input.looks[0].pieces[0].sketch_item_id).toBeNull();
    expect(rangeCritic.input.safeParse(input).success).toBe(true);
  });

  it("sends the sketches it read after the material, at low resolution", () => {
    const kabir = studentOf(t, "kabirmenon");
    const project = t.projects.find((row) => row.owner_id === kabir.id && t.range_plans.some((plan) => plan.project_id === row.id))!;
    const scope = assistantScope(t, kabir, project.id, null);
    const { input, pictureIds } = rangeCriticInputFor(scope, null);
    const pictures = pictureIds.slice(0, 2).map((itemId) => ({ itemId, mime: "image/png" as const, base64: "AAAA" }));
    const built = rangeCritic.build(input, { ...studentContext(scope, NOW), pictures });
    const images = built.parts.filter((part) => part.kind === "image");
    expect(images).toHaveLength(pictures.length);
    expect(built.parts[0].kind).toBe("text");
    expect(built.parts.at(-1)?.kind).toBe("text");
    if (pictures.length > 0) expect(JSON.parse((built.parts[0] as { text: string }).text).material.sketches_attached).toEqual(pictures.map((p) => p.itemId));
    // Text mode: no pictures, no image parts.
    expect(rangeCritic.build(input, studentContext(scope, NOW)).parts.every((part) => part.kind === "text")).toBe(true);
  });
});

function pack(over: Partial<TechPack> = {}): TechPack {
  return {
    id: "pack",
    project_id: "p",
    look_name: "Look 2, the kurta",
    sizes: ["S", "M", "L"],
    sample_size: "M",
    measurements: [
      { code: "A", name: "Bust", values: { S: 88, M: 93, L: 98 }, tolerance: 1 },
      { code: "B", name: "Length", values: { S: 100, M: 99, L: 104 }, tolerance: 1 },
    ],
    bom: [
      { item: "Khadi", details: "Handwoven", qty: "2.8 m" },
      { item: "Buttons", details: "Horn", qty: "6" },
    ],
    flats: { front: null, back: null, callouts: [{ flat: "front", x: 0.5, y: 0.5, label: "A" }] },
    updated_at: ctx.now,
    ...over,
  };
}

describe("tech pack rules", () => {
  it("finds grading out of order, a quantity with no unit and points not called out", () => {
    const rules = techPackRules(pack());
    expect(rules.find((rule) => rule.id === "grading_B")?.status).toBe("warning");
    expect(rules.find((rule) => rule.id === "bom_unit_2")?.status).toBe("info");
    expect(rules.find((rule) => rule.id === "callouts_missing")?.message).toContain("B");
    expect(rules.some((rule) => rule.status === "pass")).toBe(false);
    const clean = techPackRules(
      pack({
        measurements: [{ code: "A", name: "Bust", values: { S: 88, M: 93, L: 98 }, tolerance: 1 }],
        bom: [{ item: "Khadi", details: "Handwoven", qty: "2.8 m" }],
      }),
    );
    expect(clean.filter((rule) => rule.status === "pass").map((rule) => rule.id)).toEqual(["measurements_ok", "bom_ok"]);
  });

  it("refuses a sample size that is not a size and a point with no sample value", () => {
    const rules = techPackRules(pack({ sample_size: "XL" }));
    expect(rules.find((rule) => rule.id === "sample_size")?.status).toBe("error");
    const missing = techPackRules(pack({ measurements: [{ code: "A", name: "Bust", values: { S: 88, L: 98 }, tolerance: 1 }] }));
    expect(missing.find((rule) => rule.id === "sample_A")?.status).toBe("error");
  });

  it("checks the newest measured fitting against the spec", () => {
    const rules = techPackRules(pack(), [
      { id: "f1", project_id: "p", look_no: 2, fit_no: 1, fitted_on: "2026-10-01", photo_item_ids: [], issues: "", changes: "", next_steps: "", measured: { A: 90 } },
      { id: "f2", project_id: "p", look_no: 2, fit_no: 2, fitted_on: "2026-10-02", photo_item_ids: [], issues: "", changes: "", next_steps: "", measured: { A: 95.5 } },
    ]);
    const fit = rules.filter((rule) => rule.id.startsWith("fit_"));
    expect(fit).toHaveLength(1);
    expect(fit[0].location).toBe("Look 2, fit 2, A, bust");
    expect(fit[0].message).toContain("+2.5 cm");
  });

  it("is the technical checker's input for any student's tech pack, and refuses a project without one", () => {
    const { owner, projectId } = freshStudent();
    const scope = () => assistantScope(t, owner, projectId, null);
    expect(() => technicalCheckInputFor(scope(), { subject: null, lookNo: null, repeatId: null })).toThrow(NeedsInput);
    t.tech_packs.push({ ...pack(), project_id: projectId });
    const { input, pictureIds } = technicalCheckInputFor(scope(), { subject: null, lookNo: null, repeatId: null });
    expect(input.subject).toBe("tech_pack");
    expect(pictureIds).toEqual([]);
    expect(technicalChecker.input.safeParse(input).success).toBe(true);
    expect(() => technicalCheckInputFor(scope(), { subject: "repeat", lookNo: null, repeatId: null })).toThrow(NeedsInput);
  });
});

describe("palette suggestions", () => {
  it("refuses a student with no colored references, then reads the project's pictures", () => {
    const { owner, projectId } = freshStudent();
    const scope = () => assistantScope(t, owner, projectId, null);
    expect(() => paletteSuggestionsInputFor(scope(), { printColors: [], request: null })).toThrow(NeedsInput);
    t.items.push({
      ...t.items.find((item) => item.kind === "image")!,
      id: "own-picture",
      owner_id: owner.id,
      title: "Rust wall",
      palette: [{ name: "Laterite", hex: "#9a4a26" }],
      created_at: ctx.now,
    });
    const input = paletteSuggestionsInputFor(scope(), { printColors: [{ hex: "#2e3a87" }, { hex: "nope" }], request: null });
    expect(input.references.map((reference) => reference.id)).toEqual(["own-picture"]);
    expect(input.references[0].colors[0].hex).toBe("#9A4A26");
    expect(input.print_colors).toHaveLength(1);
    expect(input.print_colors[0].hex).toBe("#2E3A87");
  });

  it("names every color again, drops unknown references and repeats, and logs as a chore", () => {
    const input = paletteSuggestions.input.parse({ references: [{ id: "r1", title: null, colors: [{ name: "Laterite", hex: "#9A4A26" }] }] });
    const output: PaletteSuggestionsOutput = {
      palettes: [
        { name: "Warm", colors: ["#9a4a26", "#9A4A26", "#2E3A87", "#E8E4D8"], from_references: ["r1", "made-up"], note: "From the wall." },
        { name: "Same", colors: ["#2E3A87", "#E8E4D8", "#9A4A26"], from_references: ["r1"], note: "Again." },
        { name: "Cool", colors: ["#2E3A87", "#6C7FA8", "#E8E4D8"], from_references: ["r1"], note: "Cooler." },
      ],
      named: [],
    };
    expect(paletteSuggestions.check(output, input, {} as never)).toEqual([
      "palettes[0].from_references has made-up, which is not a reference id in material.references.",
    ]);
    const finished = paletteSuggestions.finish(output, input, {} as never);
    expect(finished.named).toHaveLength(2);
    expect(finished.named[0].colors.map((color) => color.hex)).toEqual(["#9A4A26", "#2E3A87", "#E8E4D8"]);
    expect(finished.named[0].colors.every((color) => color.name.length > 0)).toBe(true);
    expect(finished.named[0].from_references).toEqual(["r1"]);
    expect(paletteSuggestions.summary(finished, input)).toBe("2 palettes suggested from 1 reference");
    expect(loggedCapability("palette_suggestions")).toBe("chore");
    expect(loggedCapability("range_critic")).toBe("range_critic");
  });
});

describe("pictures for the Assistant", () => {
  it("drops a JPEG's EXIF and comments but keeps JFIF and the scan", () => {
    const segment = (marker: number, body: number[]) => [0xff, marker, 0, body.length + 2, ...body];
    const jpeg = new Uint8Array([
      0xff, 0xd8,
      ...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0]),
      ...segment(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, 1, 2]),
      ...segment(0xfe, [0x68, 0x69]),
      ...segment(0xdb, [0, 1]),
      0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9,
    ]);
    const out = stripPicture(jpeg)!;
    expect(out.mime).toBe("image/jpeg");
    expect([...out.bytes]).toEqual([0xff, 0xd8, ...segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0]), ...segment(0xdb, [0, 1]), 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]);
  });

  it("keeps only a PNG's drawing chunks, and refuses what it cannot read", () => {
    const ihdr = pngChunk("IHDR", new Uint8Array(13));
    const text = pngChunk("tEXt", new TextEncoder().encode("Location\0Somewhere"));
    const idat = pngChunk("IDAT", new Uint8Array([1, 2, 3]));
    const iend = pngChunk("IEND", new Uint8Array());
    const join = (...parts: Uint8Array[]) => {
      const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let at = 0;
      for (const part of parts) {
        out.set(part, at);
        at += part.length;
      }
      return out;
    };
    const out = stripPicture(join(PNG_SIGNATURE, ihdr, text, idat, iend))!;
    expect(out.mime).toBe("image/png");
    expect([...out.bytes]).toEqual([...join(PNG_SIGNATURE, ihdr, idat, iend)]);
    expect(stripPicture(new TextEncoder().encode("GIF89a"))).toBeNull();
  });
});

describe("Add to stage notes from an Assistant result", () => {
  it("appends the kept text as the Assistant's and marks the result applied; never into the Brief or from another project", () => {
    const { owner, projectId } = freshStudent();
    const other = createProject(t, owner, { title: "Another", color: "#2E3A87" }, ctx);
    const stage = t.project_stages.find((row) => row.project_id === projectId && row.stage !== "brief")!;
    const action = logAiAction(
      t,
      owner,
      {
        owner_id: owner.id,
        project_id: projectId,
        capability: "writing",
        stage: stage.stage,
        summary: "Draft",
        input_hash: "h",
        output: { draft: "x" },
        tokens_in: 1,
        tokens_out: 1,
        tokens_reasoning: 0,
        provider: "groq",
        model: "m",
        status: "ok",
        counted: true,
        prompt_version: 1,
        latency_ms: 1,
        created_at: ctx.now,
      },
      ctx,
    );
    const updated = addAssistantNote(t, owner, { projectId, actionId: action.id, stage: null, text: "  A draft she kept.  " }, ctx);
    expect(updated.body?.endsWith("A draft she kept.")).toBe(true);
    expect(updated.assistant_notes.at(-1)).toMatchObject({ text: "A draft she kept.", capability: "writing", ai_action_id: action.id });
    expect(t.ai_actions.find((row) => row.id === action.id)?.applied_at).toBe(ctx.now);
    expect(() => addAssistantNote(t, owner, { projectId, actionId: action.id, stage: "brief", text: "x" }, ctx)).toThrow(EditError);
    expect(() => addAssistantNote(t, owner, { projectId: other.id, actionId: action.id, stage: null, text: "x" }, ctx)).toThrow(EditError);
  });
});
