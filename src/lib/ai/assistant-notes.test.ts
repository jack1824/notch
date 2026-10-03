import { describe, expect, it } from "vitest";
import { chaptersOf } from "../data/public";
import { appendStageNotes } from "../store/edits-stages";
import { buildSeed } from "../store/seed";
import { studentOwnText } from "./assistant-notes";

const research = [
  "Research (Assistant): Kalamkari pen drawn temple cloths",
  '- Temple cloths were drawn with a bamboo pen [1] "drawn with a kalam"',
  "",
  "Sources:",
  "1. Temple cloth, Victoria and Albert Museum, © Victoria and Albert Museum, London. https://collections.vam.ac.uk/item/O130708/",
].join("\n");

describe("studentOwnText", () => {
  it("keeps the student's text and leaves out a research block with its sources", () => {
    const body = `My visit to the workshop.\n\n${research}\n\nI want to try the pen myself.`;
    const own = studentOwnText(body, [{ text: research }]);
    expect(own).toBe("My visit to the workshop.\n\nI want to try the pen myself.");
    expect(own).not.toMatch(/vam\.ac\.uk|Victoria and Albert|Assistant/);
  });

  it("is null when the stage holds only the Assistant's blocks", () => {
    expect(studentOwnText(research, [{ text: research }])).toBeNull();
    expect(studentOwnText("A draft.\n\nA second draft.", [{ text: "A draft." }, { text: "A second draft." }])).toBeNull();
  });

  it("keeps a block the student has edited since, as hers", () => {
    const edited = research.replace("Temple cloths", "Our temple cloths");
    expect(studentOwnText(edited, [{ text: research }])).toBe(edited);
  });

  it("leaves text alone when the Assistant added nothing", () => {
    expect(studentOwnText("  Notes \r\non the brief ", [])).toBe("Notes \non the brief");
    expect(studentOwnText(null, [{ text: "x" }])).toBeNull();
    expect(studentOwnText("   ", undefined)).toBeNull();
  });

  it("takes out each recorded copy once, keeping the student's repeat of the same words", () => {
    const body = "Same line.\n\nSame line.";
    expect(studentOwnText(body, [{ text: "Same line." }])).toBe("Same line.");
  });
});

describe("public chapters", () => {
  it("never carry what the Assistant added to a published project's notes", () => {
    const t = buildSeed();
    // Any published project with a research stage, whoever owns it.
    const project = t.projects.find((row) => row.published_at && t.project_stages.some((stage) => stage.project_id === row.id && stage.stage === "research"))!;
    const owner = t.profiles.find((profile) => profile.id === project.owner_id)!;
    const ctx = { now: "2026-10-03T10:00:00.000Z", newId: () => "note-test" };
    appendStageNotes(t, owner, project.id, "research", research, { capability: "research_partner", aiActionId: null }, ctx);
    const chapter = chaptersOf(t, project).find((row) => row.stage === "research");
    expect(chapter?.body ?? "").not.toMatch(/Research \(Assistant\)|vam\.ac\.uk|Sources:/);
  });
});
