import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { TOOL_SOON_SLUGS, toolComingSoon } from "@/lib/studio-nav";

// The tools under /studio/tools that are not built yet (docs/SCREENS.md §15, §16, §18, §20,
// §22): the Repeat Maker, Colorway Studio, Weave Draft Studio, Motif Tracer and Croqui
// library. Each says what it will do (the tool registry, src/lib/tools.ts) and when it
// arrives, and leads back to Today. The built tools and the reel generator have their own
// static segments, which win over this one; any other name is a 404.

export const dynamicParams = false;

// Spelled out rather than PageProps<"/studio/tools/[tool]">, so the page type-checks before
// Next regenerates its route types.
interface ToolPageProps {
  params: Promise<{ tool: string }>;
}

export function generateStaticParams(): { tool: string }[] {
  return TOOL_SOON_SLUGS.map((tool) => ({ tool }));
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { tool } = await params;
  const page = toolComingSoon(tool);
  return page ? { title: page.title } : {};
}

export default async function ToolComingSoonPage({ params }: ToolPageProps) {
  const { tool } = await params;
  const page = toolComingSoon(tool);
  if (!page) notFound();
  return <ComingSoon title={page.title} description={page.description} arrives={page.arrives} tool />;
}
