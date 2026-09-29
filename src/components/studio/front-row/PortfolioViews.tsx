import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { FrontRowView } from "@/lib/data/studio";
import { ViewsChart } from "./ViewsChart";

// "Portfolio views" (FrontRow.dc.html:50-65): the totals on the title's baseline, the line
// chart and its legend.

export interface PortfolioViewsProps {
  totals: FrontRowView["totals"];
  series: FrontRowView["series"];
  className?: string;
}

// The tape swatch has the chart line's 1px ink edge (ViewsChart), so it reads on the card.
const LEGEND = [
  { label: "All views", swatch: "bg-indigo" },
  { label: "Recruiters and brands", swatch: "bg-tape outline outline-ink/55" },
] as const;

export function PortfolioViews({ totals, series, className }: PortfolioViewsProps) {
  const views = totals.views.toLocaleString("en-IN");
  const recruiters = totals.recruiters.toLocaleString("en-IN");

  return (
    <Panel
      title="Portfolio views"
      titleSize={17}
      padding={20}
      gap={10}
      // In a narrow panel (phones) the totals drop under the title instead of squeezing it.
      headerClassName="flex-wrap gap-y-1"
      action={
        <span className="font-mono text-12 whitespace-nowrap text-ink-2">
          <span aria-hidden="true">{`${views} views | ${recruiters} by recruiters`}</span>
          <span className="sr-only">{`${views} views, ${recruiters} by recruiters and brands`}</span>
        </span>
      }
      className={className}
    >
      <ViewsChart series={series} />
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-13 text-ink-2">
        {LEGEND.map(({ label, swatch }) => (
          <span key={label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cx("h-[3px] w-4 shrink-0 forced-color-adjust-none", swatch)} />
            {label}
          </span>
        ))}
      </div>
    </Panel>
  );
}
