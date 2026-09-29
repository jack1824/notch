"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { SegmentedControl, type SegmentedControlOption } from "@/components/ui/SegmentedControl";
import type { FrontRowPeriod, FrontRowView } from "@/lib/data/studio";
import { FrontRowEmpty } from "./FrontRowEmpty";
import { FrontRowInsights } from "./FrontRowInsights";
import { PortfolioViews } from "./PortfolioViews";
import { ProjectViews } from "./ProjectViews";
import { ReelsAndAds } from "./ReelsAndAds";
import { VisitorSources } from "./VisitorSources";
import { WhoLooked } from "./WhoLooked";

// Front Row (docs/mockups/FrontRow.dc.html, docs/SCREENS.md §7): who looked at the
// portfolio and what to do next. All three periods arrive at once, so switching is instant;
// the choice is kept in the URL (?period=) so a reload or a shared link opens on it.

const PERIODS: readonly SegmentedControlOption<FrontRowPeriod>[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "season", label: "Season" },
];

export interface FrontRowProps {
  views: Record<FrontRowPeriod, FrontRowView>;
  initialPeriod: FrontRowPeriod;
  /** The page before anyone has looked (?empty=1). */
  empty?: boolean;
}

/** "Monsoon, reworked in khadi" is "Monsoon" in a sentence. */
function shortTitle(title: string): string {
  return title.split(",")[0].trim();
}

export function FrontRow({ views, initialPeriod, empty = false }: FrontRowProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [period, setPeriod] = useState(initialPeriod);
  const view = views[period];

  function choosePeriod(next: FrontRowPeriod) {
    setPeriod(next);
    const params = new URLSearchParams(window.location.search);
    params.set("period", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  const lead = view.projects[0];

  return (
    // Page padding 26 32 (FrontRow.dc.html:23), 20 16 on phones. From lg the page fills the
    // screen so the last row reaches down as in the mockup, and ends 96px up, clear of the
    // capture button.
    <div className="flex flex-col gap-4.5 px-4 py-5 md:px-8 md:py-6.5 lg:min-h-dvh lg:pb-24">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-4">
        <h1 className="grow font-serif text-44">Front Row</h1>
        <SegmentedControl
          size="sm"
          aria-label="Period"
          options={PERIODS}
          value={period}
          onValueChange={choosePeriod}
        />
      </div>

      {empty ? (
        <FrontRowEmpty portfolioHref={view.portfolioHref} />
      ) : (
        <>
          <FrontRowInsights
            insights={view.insights}
            leadProject={lead ? shortTitle(lead.title) : null}
            portfolioHref={view.portfolioHref}
          />

          {/* FrontRow.dc.html:48-72: the chart takes 1.6 parts, Who looked 1. Stacked below lg. */}
          <div className="flex flex-col gap-4 lg:flex-row">
            <PortfolioViews totals={view.totals} series={view.series} className="min-w-0 lg:flex-[1.6]" />
            <WhoLooked viewers={view.whoLooked} className="min-w-0 lg:flex-1" />
          </div>

          {/* FrontRow.dc.html:74-96: three equal panels that fill the rest of the height. */}
          <div className="flex flex-col gap-4 lg:flex-1 lg:flex-row">
            <ProjectViews projects={view.projects} className="min-w-0 lg:flex-1" />
            <VisitorSources sources={view.sources} className="min-w-0 lg:flex-1" />
            <ReelsAndAds assets={view.assets} className="min-w-0 lg:flex-1" />
          </div>
        </>
      )}
    </div>
  );
}
