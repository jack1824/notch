import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { STUDIO_SOON_SLUGS, studioComingSoon } from "@/lib/studio-nav";

// The Studio pages and tools that are not built yet and live at /studio/<name>
// (docs/SCREENS.md §3, §17, §19, §26): /studio/someday, /studio/calendar,
// /studio/opportunities, /studio/materials and /studio/collaborators, and the Sample Log
// (/studio/samples), Craft studies (/studio/crafts) and Print Studio (/studio/print). Each says
// what it will do, and a tool says when it arrives. The other unbuilt tools have their own
// routes under tools/ and workbench/[projectId]/. Any other /studio/<name> is a 404; the built
// pages (swatchbook, workbench, front-row) are static segments and win over this one.

export const dynamicParams = false;

// Spelled out rather than PageProps<"/studio/[feature]">, so the page type-checks before
// Next regenerates its route types.
interface FeaturePageProps {
  params: Promise<{ feature: string }>;
}

export function generateStaticParams(): { feature: string }[] {
  return STUDIO_SOON_SLUGS.map((feature) => ({ feature }));
}

export async function generateMetadata({ params }: FeaturePageProps): Promise<Metadata> {
  const { feature } = await params;
  const page = studioComingSoon(feature);
  return page ? { title: page.title } : {};
}

export default async function ComingSoonPage({ params }: FeaturePageProps) {
  const { feature } = await params;
  const page = studioComingSoon(feature);
  if (!page) notFound();
  return <ComingSoon title={page.title} description={page.description} arrives={page.arrives} tool={page.tool} />;
}
