import { describe, expect, it } from "vitest";
import { capitalize, counted, lookList, lookNumbers, percentages } from "./format";

describe("lookList", () => {
  it("writes look numbers the way the mockup does", () => {
    expect(lookList([1, 2, 3])).toBe("looks 1 to 3"); // RangePlanner.dc.html:58
    expect(lookList([5])).toBe("look 5");
    expect(lookList([1, 2])).toBe("looks 1 and 2");
    expect(lookList([1, 3, 5])).toBe("looks 1, 3 and 5");
    expect(lookList([1, 2, 3, 5])).toBe("looks 1 to 3 and 5");
    expect(lookList([1, 2, 3, 5, 7, 8, 9])).toBe("looks 1 to 3, 5 and 7 to 9");
    expect(lookList([1, 2, 4, 5])).toBe("looks 1, 2, 4 and 5");
  });

  it("sorts, drops repeats and ignores numbers that are not looks", () => {
    expect(lookList([3, 1, 2, 2])).toBe("looks 1 to 3");
    expect(lookList([0, -1, 1.5, 4])).toBe("look 4");
    expect(lookList([])).toBe("");
    expect(lookNumbers(new Set([9, 2, 9]))).toEqual([2, 9]);
  });

  it("starts a sentence with a capital", () => {
    expect(capitalize(lookList([1, 2, 3]))).toBe("Looks 1 to 3");
    expect(capitalize("")).toBe("");
  });
});

describe("counted", () => {
  it("picks the singular for exactly one", () => {
    expect(counted(1, "piece", "pieces")).toBe("1 piece");
    expect(counted(0, "piece", "pieces")).toBe("0 pieces");
    expect(counted(16, "piece", "pieces")).toBe("16 pieces");
  });
});

describe("percentages", () => {
  it("always adds up to 100", () => {
    expect(percentages([9, 4, 2, 1])).toEqual([56, 25, 13, 6]);
    expect(percentages([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percentages([2, 1])).toEqual([67, 33]);
    expect(percentages([1])).toEqual([100]);
    const many = percentages(Array.from({ length: 7 }, () => 1));
    expect(many.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("gives zeros for nothing to share and ignores bad counts", () => {
    expect(percentages([])).toEqual([]);
    expect(percentages([0, 0])).toEqual([0, 0]);
    expect(percentages([3, -2, Number.NaN, 1])).toEqual([75, 0, 0, 25]);
  });

  it("keeps huge counts exact", () => {
    expect(percentages([1e9, 1e9, 2e9])).toEqual([25, 25, 50]);
  });
});
