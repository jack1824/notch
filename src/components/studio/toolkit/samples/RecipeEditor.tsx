"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/Field";
import { formatRecipeRow, RECIPE_UNITS } from "@/lib/samples";
import { FIELD_LIMITS, isRecipeUnit, newRowForm, rowDraft, type RecipeRowForm } from "./sample-form";

// The dye recipe as structured rows (docs/BRANCH_AI_PLAN.md §4.4: "dye recipe (structured
// rows)"): each step's name, what goes in, how much and in what unit, how hot and how long.
// Two lines a step so the fields stay wide enough on a phone; each field names its step for
// screen readers ("Step 2, amount"). Under each filled step, how it reads in the detail pane
// (formatRecipeRow, in mono): "Madder root, 30% WOF, 60 min at 70 °C". "Add a step" puts the
// cursor in the new step's name.

export interface RecipeEditorProps {
  rows: readonly RecipeRowForm[];
  /** The engine's issues by field: "recipe.0.unit". */
  issues: Readonly<Record<string, string>>;
  onChange: (rows: RecipeRowForm[]) => void;
}

const SMALL = "h-11 px-2.5 font-mono text-14";

export function RecipeEditor({ rows, issues, onChange }: RecipeEditorProps) {
  const added = useRef<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!added.current) return;
    listRef.current?.querySelector<HTMLInputElement>(`[data-row="${added.current}"] input`)?.focus();
    added.current = null;
  }, [rows]);

  function update(key: string, patch: Partial<RecipeRowForm>) {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function add() {
    const row = newRowForm();
    added.current = row.key;
    onChange([...rows, row]);
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-14 font-semibold text-ink">Dye recipe</legend>
      {rows.length === 0 ? (
        <p className="text-13 text-ink-2">No steps yet. Add each step of the dye: scour, mordant, dye bath, rinse.</p>
      ) : null}
      <ol ref={listRef} className="flex flex-col">
        {rows.map((row, i) => {
          const n = i + 1;
          const at = (field: string) => issues[`recipe.${i}.${field}`];
          const problems = ["step", "amount", "unit", "temp_c", "minutes"].map(at).filter(Boolean);
          const draft = rowDraft(row);
          // Only a step whose numbers read as numbers is previewed.
          const preview = [draft.amount, draft.temp_c, draft.minutes].some((value) => Number.isNaN(value))
            ? ""
            : formatRecipeRow(draft);
          const problemId = `recipe-problem-${row.key}`;
          const describedBy = (field: string) => (at(field) ? problemId : undefined);
          return (
            <li key={row.key} data-row={row.key} className="flex flex-col gap-2 border-t border-line py-3">
              <div className="flex items-end gap-2">
                <span className="w-6 shrink-0 pb-3 font-mono text-12 text-ink-2">{String(n).padStart(2, "0")}</span>
                <label className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-12 text-ink-2">Step</span>
                  <TextInput
                    value={row.step}
                    maxLength={FIELD_LIMITS.step}
                    placeholder="Dye bath"
                    aria-label={`Step ${n}, name`}
                    aria-invalid={at("step") ? true : undefined}
                    aria-describedby={describedBy("step")}
                    onChange={(event) => update(row.key, { step: event.target.value })}
                  />
                </label>
                <label className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-12 text-ink-2">Ingredient</span>
                  <TextInput
                    value={row.ingredient}
                    maxLength={FIELD_LIMITS.ingredient}
                    placeholder="Madder root"
                    aria-label={`Step ${n}, ingredient`}
                    onChange={(event) => update(row.key, { ingredient: event.target.value })}
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-end gap-2 pl-8">
                <label className="flex w-[84px] flex-col gap-1">
                  <span className="text-12 text-ink-2">Amount</span>
                  <TextInput
                    value={row.amount}
                    inputMode="decimal"
                    className={SMALL}
                    aria-label={`Step ${n}, amount`}
                    aria-invalid={at("amount") ? true : undefined}
                    aria-describedby={describedBy("amount")}
                    onChange={(event) => update(row.key, { amount: event.target.value })}
                  />
                </label>
                <label className="flex w-[108px] flex-col gap-1">
                  <span className="text-12 text-ink-2">Unit</span>
                  <Select
                    fill="card"
                    value={row.unit}
                    aria-label={`Step ${n}, unit`}
                    aria-invalid={at("unit") ? true : undefined}
                    aria-describedby={describedBy("unit")}
                    onChange={(event) => update(row.key, { unit: isRecipeUnit(event.target.value) ? event.target.value : "" })}
                  >
                    <option value="">None</option>
                    {RECIPE_UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="flex w-[72px] flex-col gap-1">
                  <span className="text-12 text-ink-2">°C</span>
                  <TextInput
                    value={row.temp_c}
                    inputMode="decimal"
                    className={SMALL}
                    aria-label={`Step ${n}, temperature in °C`}
                    aria-invalid={at("temp_c") ? true : undefined}
                    aria-describedby={describedBy("temp_c")}
                    onChange={(event) => update(row.key, { temp_c: event.target.value })}
                  />
                </label>
                <label className="flex w-[84px] flex-col gap-1">
                  <span className="text-12 text-ink-2">Minutes</span>
                  <TextInput
                    value={row.minutes}
                    inputMode="numeric"
                    className={SMALL}
                    aria-label={`Step ${n}, time in minutes`}
                    aria-invalid={at("minutes") ? true : undefined}
                    aria-describedby={describedBy("minutes")}
                    onChange={(event) => update(row.key, { minutes: event.target.value })}
                  />
                </label>
                <Button
                  variant="quiet"
                  size="md"
                  icon={X}
                  aria-label={`Remove step ${n}`}
                  className="ml-auto"
                  onClick={() => onChange(rows.filter((candidate) => candidate.key !== row.key))}
                />
              </div>
              {problems.length > 0 ? (
                <p id={problemId} className="pl-8 text-13 font-semibold text-ink">
                  {problems[0]}
                </p>
              ) : preview ? (
                <p className="pl-8 font-mono text-12 text-ink-2">{preview}</p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Button
        variant="outline"
        size="sm"
        icon={Plus}
        className="self-start"
        aria-disabled={rows.length >= FIELD_LIMITS.recipe || undefined}
        onClick={rows.length >= FIELD_LIMITS.recipe ? undefined : add}
      >
        Add a step
      </Button>
    </fieldset>
  );
}
