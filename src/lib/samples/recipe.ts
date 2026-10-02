import type { RecipeRow, RecipeUnit } from "./types";

// Dye recipes in the Sample Log (docs/BRANCH_AI_PLAN.md §4.4, line 126: "dye recipe
// (structured rows)"). How a row reads in the detail pane, as the mockup writes its dye
// lines ("Madder root, 30% WOF", "60 min at 70 C", SampleLog.dc.html:62-64), and the one sum
// a dyer does every time: grams of an ingredient from its % WOF and the fabric's weight.
// Temperatures are written "°C" (docs/SCREENS.md, line 205), not the mockup's "C".

export const RECIPE_UNITS: readonly RecipeUnit[] = ["% WOF", "g", "g/L", "ml", "ml/L", "L"];

/** 30 → "30", 2.5 → "2.5", 0.125 → "0.13": at most two decimals, no trailing zeros. */
export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** "30% WOF", "12 g", "5 g/L". A bare number when there is no unit. */
export function formatAmount(amount: number, unit: RecipeUnit | null): string {
  if (unit === null) return formatNumber(amount);
  return unit === "% WOF" ? `${formatNumber(amount)}% WOF` : `${formatNumber(amount)} ${unit}`;
}

/** 45 → "45 min", 120 → "2 h", 90 → "90 min", 2880 → "2 days". */
export function formatMinutes(minutes: number): string {
  if (minutes >= 2880 && minutes % 1440 === 0) return `${minutes / 1440} days`;
  if (minutes >= 120 && minutes % 60 === 0) return `${minutes / 60} h`;
  return `${formatNumber(minutes)} min`;
}

/** "60 min at 70 °C", "60 min", "70 °C", or null with neither. */
export function formatBath(minutes: number | null, tempC: number | null): string | null {
  if (minutes !== null && tempC !== null) return `${formatMinutes(minutes)} at ${formatNumber(tempC)} °C`;
  if (minutes !== null) return formatMinutes(minutes);
  if (tempC !== null) return `${formatNumber(tempC)} °C`;
  return null;
}

/** A row's value in the detail pane: "Madder root, 30% WOF, 60 min at 70 °C". Empty when nothing is filled. */
export function formatRecipeRow(row: RecipeRow): string {
  const parts = [
    row.ingredient?.trim() || null,
    row.amount !== null ? formatAmount(row.amount, row.unit) : null,
    formatBath(row.minutes, row.temp_c),
  ];
  return parts.filter((part): part is string => part !== null && part !== "").join(", ");
}

/** The dry weight of a piece of cloth: GSM times its area. null when a measure is missing or not above 0. */
export function fabricWeightG(gsm: number | null, widthCm: number | null, lengthCm: number | null): number | null {
  if (gsm === null || widthCm === null || lengthCm === null) return null;
  if (!(gsm > 0 && widthCm > 0 && lengthCm > 0)) return null;
  return (gsm * widthCm * lengthCm) / 10000;
}

/**
 * Grams of a % WOF ingredient for this much fabric: 30% WOF on 200 g of cloth is 60 g.
 * null for rows in other units, or without an amount or a fabric weight.
 */
export function wofGrams(row: Pick<RecipeRow, "amount" | "unit">, fabricWeight: number | null): number | null {
  if (row.unit !== "% WOF" || row.amount === null || fabricWeight === null || !(fabricWeight > 0)) return null;
  return (row.amount / 100) * fabricWeight;
}
