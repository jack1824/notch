import { describe, expect, it } from "vitest";
import { fabricWeightG, formatAmount, formatBath, formatMinutes, formatNumber, formatRecipeRow, wofGrams } from "./recipe";

describe("recipe formatting", () => {
  it("writes numbers without trailing zeros", () => {
    expect(formatNumber(30)).toBe("30");
    expect(formatNumber(2.5)).toBe("2.5");
    expect(formatNumber(0.125)).toBe("0.13");
    expect(formatNumber(0)).toBe("0");
  });

  it("writes amounts as the mockup does: 30% WOF, 12 g", () => {
    expect(formatAmount(30, "% WOF")).toBe("30% WOF");
    expect(formatAmount(12, "g")).toBe("12 g");
    expect(formatAmount(5, "g/L")).toBe("5 g/L");
    expect(formatAmount(2, null)).toBe("2");
  });

  it("writes times and temperatures, with °C", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(90)).toBe("90 min");
    expect(formatMinutes(120)).toBe("2 h");
    expect(formatMinutes(2880)).toBe("2 days");
    expect(formatMinutes(1440)).toBe("24 h");
    expect(formatBath(60, 70)).toBe("60 min at 70 °C");
    expect(formatBath(60, null)).toBe("60 min");
    expect(formatBath(null, 0)).toBe("0 °C");
    expect(formatBath(null, null)).toBeNull();
  });

  it("joins a row's parts with commas, leaving out what is empty", () => {
    expect(formatRecipeRow({ step: "Dye bath", ingredient: "Madder root", amount: 30, unit: "% WOF", temp_c: 70, minutes: 60 })).toBe(
      "Madder root, 30% WOF, 60 min at 70 °C",
    );
    expect(formatRecipeRow({ step: "Bath", ingredient: null, amount: null, unit: null, temp_c: 70, minutes: 60 })).toBe("60 min at 70 °C");
    expect(formatRecipeRow({ step: "Rinse", ingredient: "  ", amount: null, unit: null, temp_c: null, minutes: null })).toBe("");
  });
});

describe("weights", () => {
  it("weighs a piece of cloth from its GSM and size", () => {
    expect(fabricWeightG(110, 50, 50)).toBe(27.5);
    expect(fabricWeightG(200, 100, 100)).toBe(200);
    expect(fabricWeightG(null, 50, 50)).toBeNull();
    expect(fabricWeightG(110, 0, 50)).toBeNull();
    expect(fabricWeightG(-1, 50, 50)).toBeNull();
  });

  it("turns % WOF into grams: 30% WOF on 200 g is 60 g", () => {
    expect(wofGrams({ amount: 30, unit: "% WOF" }, 200)).toBe(60);
    expect(wofGrams({ amount: 10, unit: "% WOF" }, 27.5)).toBeCloseTo(2.75, 10);
    expect(wofGrams({ amount: 12, unit: "g" }, 200)).toBeNull();
    expect(wofGrams({ amount: null, unit: "% WOF" }, 200)).toBeNull();
    expect(wofGrams({ amount: 30, unit: "% WOF" }, null)).toBeNull();
    expect(wofGrams({ amount: 30, unit: "% WOF" }, 0)).toBeNull();
  });
});
