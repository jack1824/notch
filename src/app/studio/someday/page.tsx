import type { Metadata } from "next";
import { SomedayView } from "@/components/studio/swatchbook/SomedayView";
import { getSwatchbook } from "@/lib/data/studio";
import { SOMEDAY_TAG } from "@/lib/swatchbook";

// Someday (DECISIONS, de-hardcoding): the student's saves tagged Someday, newest first, as a
// filtered view of the Swatchbook. Saves are put here from the Swatchbook's "Add to project"
// (Someday) or the capture sheet's "Save to"; this page opens each one in the Swatchbook and
// takes it out again. ?empty=1 shows the empty state, as on the other Studio screens.

export const metadata: Metadata = { title: "Someday" };

// Spelled out rather than PageProps<"/studio/someday">, so the page type-checks before Next
// regenerates its route types.
interface SomedayPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SomedayPage({ searchParams }: SomedayPageProps) {
  const [params, data] = await Promise.all([searchParams, getSwatchbook()]);
  const items = params.empty === "1" ? [] : data.items.filter((item) => item.tags.includes(SOMEDAY_TAG));
  return <SomedayView items={items} />;
}
