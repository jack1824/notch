import { describe, expect, it } from "vitest";
import { ADITI_ITEMS, ADITI_NOTES, aditiContext } from "../eval/fixtures";
import { MAX_NOTE_CHARS, NOTES_BUDGET, studentTexts, WITHHELD, withholdNames, writing, writingInput, type WritingOutput } from "./writing";

const ctx = aditiContext();
const input = writingInput.parse({ target: "concept_note", notes: ADITI_NOTES });

const answer = (over: Partial<WritingOutput> = {}): WritingOutput => ({
  draft: "Monsoon, reworked in khadi is everyday clothing for the rains. I kept to four natural dyes so the Bagru printers could reproduce every print.",
  based_on: [
    { kind: "stage", ref: "brief", quote: "Everyday clothes for the monsoon, made without synthetics" },
    { kind: "stage", ref: "mood", quote: "I kept to four natural dyes" },
  ],
  gaps: ["Which wash test results can you share?"],
  placeholders_kept: [],
  ...over,
});

function request(parts: ReturnType<typeof writing.build>["parts"]) {
  return JSON.parse((parts.at(-1) as { text: string }).text).request;
}

describe("writing: build", () => {
  it("sends her notes and the project, never every saved item, and asks last with the word limit", () => {
    const { parts } = writing.build(input, ctx);
    const material = JSON.parse((parts[0] as { text: string }).text).material;
    expect(material.notes.map((note: { ref: string }) => note.ref)).toEqual([...ADITI_NOTES.map((note) => note.ref), "project-monsoon"]);
    // Saved items are sent only when the route passes the ones she picked as notes: the store
    // cannot tell her words from a caption saved with a pin, and a request must stay small.
    expect(JSON.stringify(material)).not.toContain(ADITI_ITEMS.bagruNote.id);
    expect(material.project).toMatchObject({ id: "project-monsoon", description: null });
    expect(request(parts)).toEqual({
      task: "Draft this piece in the student's voice from material.notes.",
      target: "Concept note",
      max_words: 250,
      tone: "plain",
      student_adds: null,
    });
  });

  it("takes withheld names out before anything is sent", () => {
    const withheld = writingInput.parse({
      target: "design_statement",
      notes: [{ kind: "stage", ref: "research", label: "Research", text: "Ramesh  Chhipa showed me the dabu. RAMESH CHHIPA carved the block." }],
      request: "Thank Ramesh Chhipa.",
      withheld_names: ["Ramesh Chhipa"],
    });
    const { parts } = writing.build(withheld, ctx);
    const sent = parts.map((part) => (part as { text: string }).text).join("\n");
    expect(sent).not.toMatch(/ramesh/i);
    expect(sent).toContain(WITHHELD);
  });

  it("joins notes with the same kind and ref", () => {
    const joined = studentTexts(
      writingInput.parse({
        target: "bio",
        notes: [
          { kind: "item", ref: ADITI_ITEMS.bagruNote.id, label: "Note", text: "Printed with them in July." },
          { kind: "profile", ref: "profile", label: "Profile", text: "Final year, Chennai." },
          { kind: "item", ref: ADITI_ITEMS.bagruNote.id, label: "Note", text: "Madder fades on khadi after 3 washes." },
        ],
      }),
      ctx,
    );
    const note = joined.find((text) => text.ref === ADITI_ITEMS.bagruNote.id)!;
    expect(note.text).toContain("Printed with them in July.");
    expect(note.text).toContain("Madder fades on khadi");
  });

  it("cuts long notes and leaves out notes past the budget, and checks quotes on exactly what was sent", () => {
    const long = "Indigo vat notes. ".repeat(400);
    const many = writingInput.parse({
      target: "concept_note",
      notes: Array.from({ length: 12 }, (_, i) => ({ kind: "stage" as const, ref: `stage-${i}`, label: `Stage ${i}`, text: `${i} ${long}` })),
    });
    const texts = studentTexts(many, aditiContext({ project: null }));
    expect(texts.every((text) => text.text.length <= MAX_NOTE_CHARS + 2)).toBe(true);
    expect(texts.reduce((sum, text) => sum + text.text.length, 0)).toBeLessThanOrEqual(NOTES_BUDGET);
    expect(texts.length).toBeLessThan(12);
    const sent = writing.build(many, aditiContext({ project: null })).parts.map((part) => (part as { text: string }).text).join("");
    expect(sent.length).toBeLessThan(NOTES_BUDGET * 1.3);
  });

  it("matches names whole, ignoring case and spacing", () => {
    expect(withholdNames("Ramesh and Rameshwaram", ["ramesh"])).toBe(`${WITHHELD} and Rameshwaram`);
    expect(withholdNames("text (a+b)", ["a+b"])).toBe(`text (${WITHHELD})`);
  });

  it("takes withheld names out of note labels, item notes and the project title too (the checker's probe)", () => {
    const named = aditiContext({
      project: { id: "p1", title: "Blocks with Rukhsana Bano", description: "Working with Rukhsana Bano in Bagru.", stage: "research", juryDate: "2026-12-18" },
    });
    const withheld = writingInput.parse({
      target: "caption",
      notes: [
        { kind: "stage", ref: "research", label: "Notes from Rukhsana Bano", text: "Rukhsana Bano showed me the dabu." },
        { kind: "item", ref: "i1", label: "Rukhsana Bano at her table", text: "Rukhsana Bano carved this block." },
      ],
      withheld_names: [{ name: "Rukhsana Bano", role: "the block printer" }],
    });
    const sent = writing.build(withheld, named).parts.map((part) => (part as { text: string }).text).join("\n");
    expect(sent).not.toMatch(/rukhsana|bano/i);
    expect(sent).toContain("Notes from [the block printer]");
    expect(sent).toContain("Blocks with [the block printer]");
    // The repair call quotes the label back: it is redacted there too.
    const issues = writing.check(
      { draft: "A caption.", based_on: [{ kind: "stage", ref: "research", quote: "not in the note at all" }], gaps: [], placeholders_kept: [] },
      withheld,
      named,
    );
    expect(issues.join(" ")).not.toMatch(/rukhsana/i);
    // A quote of the redacted text checks out.
    expect(
      writing.check({ draft: "A caption.", based_on: [{ kind: "stage", ref: "research", quote: "[the block printer] showed me the dabu" }], gaps: [], placeholders_kept: [] }, withheld, named),
    ).toEqual([]);
  });
});

describe("writing: check", () => {
  it("passes a draft whose quotes are all in her notes", () => {
    expect(writing.check(answer(), input, ctx)).toEqual([]);
  });

  it("accepts quotes from a picked item's note and the project description, and refuses an item she did not pick", () => {
    const withItem = writingInput.parse({
      target: "concept_note",
      notes: [...ADITI_NOTES, { kind: "item", ref: ADITI_ITEMS.bagruNote.id, label: "Bagru note", text: ADITI_ITEMS.bagruNote.note! }],
    });
    const ok = answer({
      based_on: [
        { kind: "item", ref: ADITI_ITEMS.bagruNote.id, quote: "madder fades on khadi after 3 washes" },
        { kind: "project", ref: "project-monsoon", quote: "printed with natural dyes" },
      ],
    });
    expect(writing.check(ok, withItem, ctx)).toEqual([]);
    expect(writing.check(ok, input, ctx)).toEqual([
      `based_on[0] names item "${ADITI_ITEMS.bagruNote.id}", which is not in material.notes: use a kind and ref from there.`,
    ]);
  });

  it("flags a quote that is not in her notes, or a note that does not exist", () => {
    const issues = writing.check(
      answer({
        based_on: [
          { kind: "stage", ref: "mood", quote: "I won the Woolmark Prize" },
          { kind: "stage", ref: "final", quote: "anything at all here" },
          { kind: "stage", ref: "brief", quote: "Everyday clothes ... without synthetics" },
        ],
      }),
      input,
      ctx,
    );
    expect(issues).toEqual([
      'based_on[0].quote is not word for word in the note "Mood and color": copy the words exactly.',
      'based_on[1] names stage "final", which is not in material.notes: use a kind and ref from there.',
      'based_on[2].quote joins pieces of the note "Brief" with an ellipsis: copy one continuous span.',
    ]);
  });

  it("asks for at least one source note", () => {
    expect(writing.check(answer({ based_on: [] }), input, ctx)).toEqual([
      "based_on is empty: list at least one note the draft uses, with an exact quote.",
    ]);
  });

  it("asks for a shorter draft past the target's limit", () => {
    const caption = writingInput.parse({ target: "caption", notes: ADITI_NOTES });
    const long = answer({ draft: Array.from({ length: 80 }, () => "word").join(" ") });
    expect(writing.check(long, caption, ctx)).toEqual(["The draft has 80 words; a caption is at most 60."]);
    expect(writing.check(answer({ draft: Array.from({ length: 70 }, () => "word").join(" ") }), caption, ctx)).toEqual([]);
  });
});

describe("writing: finish and summary", () => {
  it("keeps only quotes that check out, without repeats", () => {
    const finished = writing.finish(
      answer({
        based_on: [
          { kind: "stage", ref: "mood", quote: " I kept to four natural dyes " },
          { kind: "stage", ref: "mood", quote: "i kept to four NATURAL dyes" },
          { kind: "stage", ref: "mood", quote: "I won the Woolmark Prize" },
        ],
      }),
      input,
      ctx,
    );
    expect(finished.based_on).toEqual([{ kind: "stage", ref: "mood", quote: "I kept to four natural dyes" }]);
  });

  it("never lets a withheld name through, and keeps only placeholders the draft has", () => {
    const withheld = writingInput.parse({ target: "design_statement", notes: ADITI_NOTES, withheld_names: ["Ramesh"] });
    const finished = writing.finish(
      answer({ draft: "Ramesh showed me the dabu. The motif means [as told by the artisan].", placeholders_kept: ["[as told by the artisan]", "[date]"] }),
      withheld,
      ctx,
    );
    expect(finished.draft).toBe(`${WITHHELD} showed me the dabu. The motif means [as told by the artisan].`);
    expect(finished.placeholders_kept).toEqual(["[as told by the artisan]"]);
  });

  it("never puts a withheld name in the AI log's line (the checker's probe)", () => {
    const withheld = writingInput.parse({
      target: "caption",
      notes: [{ kind: "stage", ref: "research", label: "Rukhsana Bano visit", text: "She showed me the dabu resist on teak blocks." }],
      withheld_names: ["Rukhsana Bano"],
    });
    const finished = writing.finish(
      { draft: "I learned the dabu resist.", based_on: [{ kind: "stage", ref: "research", quote: "showed me the dabu resist" }], gaps: [], placeholders_kept: [] },
      withheld,
      ctx,
    );
    expect(writing.summary(finished, withheld)).toBe(`Caption drafted from your ${WITHHELD} visit notes`);
  });

  it("names the stage the draft came from in the AI log", () => {
    expect(writing.summary(answer({ based_on: [{ kind: "stage", ref: "mood", quote: "x" }] }), input)).toBe(
      "Concept note drafted from your Mood and color notes",
    );
    expect(writing.summary(answer(), input)).toBe("Concept note drafted from your notes");
  });
});
