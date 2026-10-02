"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { cx } from "@/lib/cx";
import { templateBand, type PortfolioTemplate } from "@/lib/templates";
import type { Hex, TemplateId } from "@/lib/types";

// The template picker (Generator.dc.html:58-67, tile styles :96-98): the eight templates in
// two columns, each a swatch of its page color with a band of the project color, then the
// chosen template's one-line description. A radio group: one tab stop (the chosen template),
// arrow keys move the choice, Home and End jump to the first and last. onChange says how the
// choice was made, so the generator can wait for the keys to stop before saving it.

/** A click (or Space, Enter) picks a template; the keys move through them. */
export type TemplateChoiceSource = "click" | "keys";

export interface TemplatePickerProps {
  templates: readonly PortfolioTemplate[];
  value: TemplateId;
  onChange: (id: TemplateId, source: TemplateChoiceSource) => void;
  /** The swatch band's color (templateBand). */
  projectColor: Hex;
}

export function TemplatePicker({ templates, value, onChange, projectColor }: TemplatePickerProps) {
  const labelId = useId();
  const descriptionId = useId();
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = templates.find((template) => template.id === value) ?? templates[0];

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = templates.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = index === last ? 0 : index + 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = index === 0 ? last : index - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    onChange(templates[next].id, "keys");
    radios.current[next]?.focus();
  }

  return (
    <>
      <span id={labelId} className="text-14 font-semibold">
        Template
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2"
      >
        {templates.map((template, index) => {
          const checked = template.id === chosen.id;
          return (
            <button
              key={template.id}
              ref={(element) => {
                radios.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => onChange(template.id, "click")}
              onKeyDown={(event) => move(event, index)}
              className={cx(
                "flex min-h-11 cursor-pointer flex-col gap-1.5 border p-2 text-left text-ink transition-colors",
                // Two pixels of indigo without moving anything: the 1px border plus a 1px
                // ring inside it (the mockup swaps a 1px border for a 2px one).
                checked ? "border-indigo bg-card inset-ring inset-ring-indigo" : "border-line hover:border-chalk",
              )}
            >
              <span
                aria-hidden="true"
                className="block h-14 border border-line"
                style={{
                  backgroundColor: template.background,
                  boxShadow: `inset 0 -18px 0 ${templateBand(template, projectColor)}`,
                }}
              />
              <span className="text-13 font-semibold">{template.name}</span>
            </button>
          );
        })}
      </div>
      <p id={descriptionId} className="text-13 leading-normal text-ink-2">
        {chosen.description}
      </p>
    </>
  );
}
