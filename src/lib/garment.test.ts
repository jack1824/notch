import { describe, expect, it } from "vitest";
import { garmentFor } from "./garment";

describe("garmentFor", () => {
  it("draws the garment the words name first, a dress when none does", () => {
    expect(garmentFor("Look 3, the rain dress")).toBe("dress");
    expect(garmentFor("Indigo chore jacket")).toBe("jacket");
    expect(garmentFor("Wide trousers and a shirt")).toBe("trouser");
    expect(garmentFor("Kolam, knitted")).toBe("kurta");
    expect(garmentFor("Untitled", null, "A tunic study")).toBe("kurta");
    expect(garmentFor("Monsoon, reworked in khadi")).toBe("dress");
    expect(garmentFor()).toBe("dress");
  });
});
