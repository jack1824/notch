import { useId } from "react";
import { InsightAction } from "@/components/studio/today/InsightAction";
import { DarkPanel } from "@/components/ui/DarkPanel";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { FrontRowView } from "@/lib/data/front-row";

// The insights row (FrontRow.dc.html:33-46): at most three plain sentences from the rules over
// the student's events (docs/DATA_MODEL.md, Insight rules), the lead one on night with its
// action as the light pill, the others with theirs as a text control. Every action runs:
// reorder the portfolio, open the tech pack, or copy a link.

export interface FrontRowInsightsProps {
  insights: FrontRowView["insights"];
  portfolioHref: string;
  shareLinks: FrontRowView["shareLinks"];
}

// One column per insight from md up, written out so Tailwind sees each class.
const COLUMNS = ["md:grid-cols-1", "md:grid-cols-2", "md:grid-cols-3"];

export function FrontRowInsights({ insights, portfolioHref, shareLinks }: FrontRowInsightsProps) {
  const headingId = useId();
  const [lead, ...others] = insights.slice(0, 3);
  if (!lead) return null;

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        Insights
      </h2>
      <ul className={cx("grid gap-4", COLUMNS[Math.min(insights.length, 3) - 1])}>
        <li className="flex">
          <DarkPanel as="div" padding={20} gap={12} className="flex-1">
            <p className="font-serif text-25">{lead.text}</p>
            <InsightAction action={lead.action} portfolioHref={portfolioHref} shareLinks={shareLinks} tone="onDark" size="sm" />
          </DarkPanel>
        </li>
        {others.map((insight) => (
          <li key={insight.rule} className="flex">
            <Panel as="div" padding={20} gap={12} className="flex-1">
              <p className="font-serif text-25">{insight.text}</p>
              <InsightAction action={insight.action} portfolioHref={portfolioHref} shareLinks={shareLinks} tone="text" />
            </Panel>
          </li>
        ))}
      </ul>
    </section>
  );
}
