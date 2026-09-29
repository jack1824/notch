import { describe, expect, it } from "vitest";
import { initialsOf } from "./initials";

describe("initialsOf", () => {
  it("takes the first letter of the first two words", () => {
    expect(initialsOf("Aditi Rao")).toBe("AR");
    expect(initialsOf("Rhea D'Souza")).toBe("RD");
    expect(initialsOf("Kabir Menon Iyer")).toBe("KM");
  });

  it("handles one word, extra spaces, lowercase and an empty name", () => {
    expect(initialsOf("Aditi")).toBe("A");
    expect(initialsOf("  meera   iyer ")).toBe("MI");
    expect(initialsOf("")).toBe("");
  });
});
