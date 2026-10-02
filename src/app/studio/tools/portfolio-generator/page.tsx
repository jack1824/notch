import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { Generator } from "@/components/studio/generator/Generator";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { getGenerator } from "@/lib/data/studio";
import { TEMPLATES } from "@/lib/templates";
import type { TemplateId } from "@/lib/types";

// The portfolio generator (docs/SCREENS.md §8, Generator.dc.html). ?project= picks the
// project (else the lead active one); ?template= opens on a template other than the
// project's own. A student with no project in progress is sent to start one.

export const metadata: Metadata = { title: "Portfolio generator" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isTemplateId(value: string | undefined): value is TemplateId {
  return TEMPLATES.some((template) => template.id === value);
}

export default async function PortfolioGeneratorPage({
  searchParams,
}: PageProps<"/studio/tools/portfolio-generator">) {
  const params = await searchParams;
  const view = await getGenerator(first(params.project));
  const template = first(params.template);
  if (!view) {
    return (
      <ComingSoon
        tool
        title="Portfolio generator"
        status="No project in progress"
        description="The generator lays out a project's stages, pictures and palette as a portfolio. Start a project on the Workbench first."
        action={{ label: "Create a project", href: "/studio/workbench?new=1" }}
      />
    );
  }

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts with its own template and files. */}
      <Generator
        key={view.project.id}
        view={view}
        initialTemplate={isTemplateId(template) ? template : view.project.template}
      />
    </>
  );
}
