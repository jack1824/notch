import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { COMING_SOON, type ComingSoonSlug } from "@/lib/studio-nav";

// The Studio items that are not built yet (docs/SCREENS.md §3): /studio/someday,
// /studio/calendar, /studio/opportunities, /studio/materials and /studio/collaborators each
// say what they will do. The Reel generator has its own route under tools/. Any other
// /studio/<name> is a 404; the built pages (swatchbook, workbench, front-row) are static
// segments and win over this one.

const SLUGS = (Object.keys(COMING_SOON) as (ComingSoonSlug | "reels")[]).filter(
  (slug): slug is ComingSoonSlug => slug !== "reels",
);

function isSlug(value: string): value is ComingSoonSlug {
  return (SLUGS as string[]).includes(value);
}

export const dynamicParams = false;

// Spelled out rather than PageProps<"/studio/[feature]">, so the page type-checks before
// Next regenerates its route types.
interface FeaturePageProps {
  params: Promise<{ feature: string }>;
}

export function generateStaticParams(): { feature: ComingSoonSlug }[] {
  return SLUGS.map((feature) => ({ feature }));
}

export async function generateMetadata({ params }: FeaturePageProps): Promise<Metadata> {
  const { feature } = await params;
  return isSlug(feature) ? { title: COMING_SOON[feature].title } : {};
}

export default async function ComingSoonPage({ params }: FeaturePageProps) {
  const { feature } = await params;
  if (!isSlug(feature)) notFound();
  const { title, description } = COMING_SOON[feature];
  return <ComingSoon title={title} description={description} />;
}
