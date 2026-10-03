"use client";

import Link from "next/link";
import { useCopyLink } from "@/components/studio/front-row/useCopyLink";
import { Button } from "@/components/ui/Button";
import { DarkPanel } from "@/components/ui/DarkPanel";
import { cx } from "@/lib/cx";
import type { TodayFrontRowView } from "@/lib/data/front-row";
import { InsightAction } from "./InsightAction";

// The Front Row card on Today (Studio.dc.html:60-72): the one insight that matters most from
// the rules over the student's visits, in serif on night, with its action as the light pill,
// and the portfolio link to copy beside it (docs/plans/round3/DECISIONS.md: the insight AND
// the copy-link action). Up to two lines from this week under a divider. Before anything is
// published the link would open an empty page, so the card asks for a published project first.

export interface FrontRowCardProps {
  frontRow: TodayFrontRowView;
  className?: string;
}

export function FrontRowCard({ frontRow, className }: FrontRowCardProps) {
  const copyLink = useCopyLink();
  const { insight, portfolioHref, shareLinks, hasPublished } = frontRow;
  const lines = frontRow.thisWeek.slice(0, 2);
  const plain = shareLinks.find((link) => link.ref === null);
  // The insight's own action may already copy the plain link ("Share your portfolio link...").
  const copiesPlain = insight.action.kind === "copy_link" && insight.action.ref === null;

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
      {hasPublished ? (
        <>
          <p className="font-serif text-30 leading-[1.12]">{insight.text}</p>
          <div className="flex flex-wrap gap-2.5">
            <InsightAction action={insight.action} portfolioHref={portfolioHref} shareLinks={shareLinks} tone="onDark" size="md" />
            {copiesPlain || !plain ? null : (
              <Button variant="onDarkOutline" size="md" onClick={() => copyLink(plain.path, plain.copiedTitle, portfolioHref)}>
                {plain.label}
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="font-serif text-30 leading-[1.12]">Publish a project to start sharing your portfolio.</p>
          <Button asChild variant="onDark" size="md" className="self-start">
            <Link href="/studio/workbench">Open Workbench</Link>
          </Button>
        </>
      )}
    </DarkPanel>
  );
}
