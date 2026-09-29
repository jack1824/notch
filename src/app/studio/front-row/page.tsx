import type { Metadata } from "next";
import { FrontRow } from "@/components/studio/front-row/FrontRow";
import { getFrontRow, type FrontRowPeriod } from "@/lib/data/studio";

export const metadata: Metadata = { title: "Front Row" };

const PERIODS: readonly FrontRowPeriod[] = ["7d", "30d", "season"];

function isPeriod(value: unknown): value is FrontRowPeriod {
  return typeof value === "string" && (PERIODS as readonly string[]).includes(value);
}

/** Front Row: ?period=7d|30d|season picks the period (30 days by default), ?empty=1 shows the empty state. */
export default async function FrontRowPage({ searchParams }: PageProps<"/studio/front-row">) {
  const { period, empty } = await searchParams;
  // All three periods up front, so the period control switches without a round trip.
  const [week, month, season] = await Promise.all([
    getFrontRow("7d"),
    getFrontRow("30d"),
    getFrontRow("season"),
  ]);

  return (
    <FrontRow
      views={{ "7d": week, "30d": month, season }}
      initialPeriod={isPeriod(period) ? period : "30d"}
      empty={empty === "1"}
    />
  );
}
