import type { Metadata } from "next";
import { SampleLog } from "@/components/studio/toolkit/samples/SampleLog";
import { getSampleLog } from "@/lib/data/samples";

// The Sample Log (docs/SCREENS.md §17, docs/mockups/SampleLog.dc.html). ?project= shows one
// project's samples (and new samples go to it), ?sample= opens a sample, ?new=1 opens the form,
// ?empty=1 shows the state before the first sample.

export const metadata: Metadata = { title: "Sample Log" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// Spelled out rather than PageProps<"/studio/samples">, so the page type-checks before Next
// regenerates its route types.
interface SamplesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SamplesPage({ searchParams }: SamplesPageProps) {
  const [params, view] = await Promise.all([searchParams, getSampleLog()]);
  const shown = first(params.empty) === "1" ? { ...view, samples: [], photoItems: [], clusters: [] } : view;
  return (
    <SampleLog
      view={shown}
      initial={{ project: first(params.project), sample: first(params.sample), logNew: first(params.new) === "1" }}
    />
  );
}
