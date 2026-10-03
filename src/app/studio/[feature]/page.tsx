import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon, type ComingSoonProps } from "@/components/studio/ComingSoon";
import { getStudioShell, type StudioProjectRef } from "@/lib/data/studio";
import { STUDIO_SOON_SLUGS, studioComingSoon, toolHref } from "@/lib/studio-nav";

// The Studio pages that are not built yet and live at /studio/<name> (docs/SCREENS.md §3):
// /studio/opportunities, /studio/materials and /studio/collaborators (studioComingSoon), plus any unbuilt tool whose route is /studio/<name>
// (none now: the Sample Log and Craft studies are built at /studio/samples and /studio/crafts,
// Print Studio at /studio/tools/print-studio). Each says what it will do, and a tool says when
// it arrives. The other unbuilt tools have their own routes under tools/ and
// workbench/[projectId]/. Any other /studio/<name> is a 404; the built pages are static
// segments and win over this one.
//
// So none is a dead end, each points to what already works in its place (round 3, N1): the
// Fabric and trims of the student's lead project for the Material library (a start on a
// project when there is none), Front Row for Opportunities, Craft studies for Collaborators.
// Someday and Calendar are real pages at /studio/someday and /studio/calendar now.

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

/** What works now in place of the page at /studio/{slug}, for the student's lead project. */
function meanwhileFor(slug: string, project: StudioProjectRef | null): ComingSoonProps["meanwhile"] {
  switch (slug) {
    case "materials":
      return project
        ? {
            text: "Log each project's fabrics and trims, with suppliers, prices and quantities, in Fabric and trims.",
            link: { label: `Open Fabric and trims for ${project.title}`, href: toolHref("materials_tracker", project) },
          }
        : {
            text: "Start a project, then log its fabrics and trims, with suppliers and prices, in Fabric and trims.",
            link: { label: "New project", href: "/studio/workbench?new=1" },
          };
    case "opportunities":
      return {
        text: "Front Row shows who looks at your portfolio and gives you links to share it.",
        link: { label: "Open Front Row", href: "/studio/front-row" },
      };
    case "collaborators":
      return {
        text: "Craft studies record the artisans you work with and how each of them wants to be credited.",
        link: { label: "Open Craft studies", href: "/studio/crafts" },
      };
    default:
      return undefined;
  }
}

export default async function ComingSoonPage({ params }: FeaturePageProps) {
  const { feature } = await params;
  const page = studioComingSoon(feature);
  if (!page) notFound();
  const { projects } = await getStudioShell();
  return (
    <ComingSoon
      title={page.title}
      description={page.description}
      arrives={page.arrives}
      tool={page.tool}
      meanwhile={meanwhileFor(feature, projects[0] ?? null)}
    />
  );
}
