import { DarkPanel } from "@/components/ui/DarkPanel";
import { cx } from "@/lib/cx";
import type { TodayView } from "@/lib/data/studio";
import { InsightAction } from "./InsightAction";
import { ShareLinkAction } from "./ShareLinkAction";

// The Front Row card on Today (Studio.dc.html:60-72): the one insight that matters most,
// in serif on night, one action, and up to two lines from this week under a divider. The
// insight's action saves (InsightAction moves its project to the front of the portfolio).
// Before anyone has looked, the insight is the "share your link" line and its action copies
// the link.

export interface FrontRowCardProps {
  insight: TodayView["insight"];
  thisWeek: string[];
  portfolioHref: string;
  /**
   * The toast after the action. The insight rules (DATA_MODEL, insights) will produce it with
   * the insight; for now it names the project the insight is about.
   */
  doneTitle?: string;
  className?: string;
}

export function FrontRowCard({
  insight,
  thisWeek,
  portfolioHref,
  doneTitle,
  className,
}: FrontRowCardProps) {
  const lines = thisWeek.slice(0, 2);

  return (
    <DarkPanel
      title="Front Row"
      action={{ label: "See analytics", href: "/studio/front-row" }}
      padding={22}
      gap={14}
      className={cx("min-w-0", className)}
      footer={
        lines.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-14 text-ink-2">This week</h3>
            <ul className="flex flex-col gap-2">
              {lines.map((line) => (
                <li key={line} className="text-15">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        ) : undefined
      }
    >
      {insight ? (
        <>
          <p className="font-serif text-30 leading-[1.12]">{insight.text}</p>
          <InsightAction
            projectId={insight.projectId}
            label={insight.action}
            doneTitle={doneTitle ?? insight.doneTitle}
            portfolioHref={portfolioHref}
          />
        </>
      ) : (
        // Nothing to say yet (docs/DATA_MODEL.md, insight rule 4), with the one action that
        // changes that. "This week" is left out above until there is something in it.
        <>
          <p className="font-serif text-30 leading-[1.12]">Share your portfolio link to start seeing who looks.</p>
          <ShareLinkAction portfolioHref={portfolioHref} />
        </>
      )}
    </DarkPanel>
  );
}
