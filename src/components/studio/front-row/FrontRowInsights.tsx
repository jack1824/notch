"use client";

import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { DarkPanel } from "@/components/ui/DarkPanel";
import { Panel } from "@/components/ui/Panel";
import { useToast } from "@/components/ui/Toast";
import type { FrontRowView } from "@/lib/data/studio";

// The insights row (FrontRow.dc.html:33-46): at most three plain sentences, the lead one on
// night with its action, the others with a hint (docs/DATA_MODEL.md, Insight rules). The lead
// insight's action moves the most viewed project to the top of the portfolio.

export interface FrontRowInsightsProps {
  insights: FrontRowView["insights"];
  /** The most viewed project's short name ("Monsoon"), for the reorder confirmation. */
  leadProject: string | null;
  portfolioHref: string;
}

export function FrontRowInsights({ insights, leadProject, portfolioHref }: FrontRowInsightsProps) {
  const { toast } = useToast();
  const headingId = useId();
  const [lead, ...others] = insights.slice(0, 3);
  if (!lead) return null;

  function reorder() {
    toast({
      title: leadProject ? `${leadProject} is first on your portfolio` : "Your portfolio order is saved",
      action: { label: "View portfolio", href: portfolioHref },
    });
  }

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        Insights
      </h2>
      <ul className="grid gap-4 md:grid-cols-3">
        <li className="flex">
          <DarkPanel as="div" padding={20} gap={12} className="flex-1">
            <p className="font-serif text-25">{lead.text}</p>
            {lead.action ? (
              <Button variant="onDark" size="sm" className="self-start" onClick={reorder}>
                {lead.action}
              </Button>
            ) : lead.hint ? (
              <p className="text-14 text-ink-2">{lead.hint}</p>
            ) : null}
          </DarkPanel>
        </li>
        {others.map((insight) => (
          <li key={insight.text} className="flex">
            <Panel as="div" padding={20} gap={12} className="flex-1">
              <p className="font-serif text-25">{insight.text}</p>
              {insight.hint ? <p className="text-14 text-ink-2">{insight.hint}</p> : null}
            </Panel>
          </li>
        ))}
      </ul>
    </section>
  );
}
