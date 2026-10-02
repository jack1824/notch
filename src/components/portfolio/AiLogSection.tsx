import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";
import type { PublicAiLogGroup } from "@/lib/data/ai-log";

// "How AI was used" at the end of a public project page (docs/SCREENS.md §14;
// docs/BRANCH_AI_PLAN.md §7.3): a quiet list of what the Assistant helped with, grouped by the
// project's stages, only when the student left "Show on my portfolio" on. Summaries only: no
// outputs, no token counts, no ids. Laid out like a chapter (heading on the left, content on
// the right) in the portfolio's own quiet type; the small notch mark is the one sign of Notch,
// as on every Assistant label.

export interface AiLogSectionProps extends Omit<ComponentProps<"section">, "children"> {
  groups: PublicAiLogGroup[];
}

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function logDate(day: string): string {
  return DATE.format(new Date(`${day}T00:00:00Z`));
}

export function AiLogSection({ groups, className, ...props }: AiLogSectionProps) {
  return (
    <section id="how-ai-was-used" aria-labelledby="ai-log-heading" className={cx("px-5 pt-16 md:px-20 md:pt-22", className)} {...props}>
      <div className="flex flex-col gap-6 border-t border-line-soft pt-8 lg:flex-row lg:gap-10 xl:gap-14">
        <div className="flex shrink-0 flex-col gap-3 lg:w-[300px] xl:w-[360px]">
          <h2 id="ai-log-heading" className="flex items-center gap-2.5 font-serif text-28 leading-[1.05] md:text-34">
            <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
              <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
            </svg>
            How AI was used
          </h2>
          <p className="max-w-[420px] text-15 leading-[1.6] text-ink-2">
            Each time Notch&apos;s studio assistant helped on this project, it was recorded here.
          </p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {groups.map((group) => (
            <div key={group.stageLabel ?? "project"} className="flex flex-col gap-2">
              <h3 className="text-14 font-semibold text-ink">{group.stageLabel ?? "Across the project"}</h3>
              <ul className="flex flex-col">
                {group.entries.map((entry, index) => (
                  <li
                    key={`${entry.date}-${entry.summary}-${index}`}
                    className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 border-t border-line-soft py-2.5 md:grid-cols-[160px_1fr_auto]"
                  >
                    <span className="text-13 text-ink-2 max-md:col-span-2">{entry.capabilityLabel}</span>
                    <span className="text-15 leading-[1.5] text-ink">{entry.summary}</span>
                    <span className="font-mono text-12 text-chalk">{logDate(entry.date)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
