import type { Metadata } from "next";
import { FrontRow } from "@/components/studio/front-row/FrontRow";
import { getFrontRowViews, type FrontRowPeriod } from "@/lib/data/front-row";

export const metadata: Metadata = { title: "Front Row" };

const PERIODS: readonly FrontRowPeriod[] = ["7d", "30d", "season"];

function isPeriod(value: unknown): value is FrontRowPeriod {
  return typeof value === "string" && (PERIODS as readonly string[]).includes(value);
}

/**
 * Front Row, the same for every student and branch: ?period=7d|30d|season picks the period
 * (30 days by default). Analytics from the student's recorded events, and the share links
 * always; the empty state (with the share links) shows until any visit is recorded, and with
 * ?empty=1.
 */
export default async function FrontRowPage({ searchParams }: PageProps<"/studio/front-row">) {
  const { period, empty } = await searchParams;
  // All three periods up front (one store read), so the period control switches without a round trip.
  const views = await getFrontRowViews();

  return (
    <FrontRow views={views} initialPeriod={isPeriod(period) ? period : "30d"} empty={empty === "1" || !views["30d"].hasData} />
  );
}
