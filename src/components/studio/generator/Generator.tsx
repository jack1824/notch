"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { GeneratorView } from "@/lib/data/studio";
import { templateById, TEMPLATES } from "@/lib/templates";
import type { Hex, TemplateId } from "@/lib/types";
import { templateFontVariables } from "./fonts";
import { GeneratorFiles } from "./GeneratorFiles";
import { TemplatePicker } from "./TemplatePicker";
import { TemplatePreview } from "./TemplatePreview";

// The portfolio generator (docs/SCREENS.md §8, Generator.dc.html): a header with the two
// outputs, then the project's files, the live preview and the template picker.
//
// From 1280 (xl) it is the mockup's three panes, filling the viewport, each scrolling on its
// own. From 1024 (lg) to 1280 the Studio sidebar leaves too little room for three panes (the
// preview would shrink to 200px at 1024), so the files sit under the templates in the right
// column. Below 1024 everything stacks: preview, templates, files.

/** What publishing still needs, as the toast says it (data labels from missingToPublish). */
const NEEDED: Record<string, string> = { Brief: "a brief", "Final looks": "a final look" };

export interface GeneratorProps {
  view: GeneratorView;
  /** The template the page opens on: ?template= when valid, else the project's own. */
  initialTemplate: TemplateId;
  className?: string;
}

export function Generator({ view, initialTemplate, className }: GeneratorProps) {
  const { toast } = useToast();
  const [templateId, setTemplateId] = useState<TemplateId>(initialTemplate);
  const template = templateById(templateId);
  const { project } = view;

  const heroColor = view.hero?.color ?? project.color;
  // Two supporting pictures; a project with fewer shows its palette in the empty places.
  const supporting: Hex[] = [
    ...new Set([
      ...view.supporting.map((picture) => picture.color),
      ...project.palette.map((color) => color.hex).filter((hex) => hex !== heroColor),
    ]),
  ].slice(0, 2);

  function exportPdf() {
    toast({
      title: "PDF export is coming soon",
      description: "It will lay out one page per chapter, A4 landscape, in the template you choose.",
    });
  }

  function publish() {
    if (view.missingToPublish.length > 0) {
      const needed = view.missingToPublish.map((label) => NEEDED[label] ?? label.toLowerCase());
      toast({
        title: `Add ${needed.join(" and ")} first`,
        action: { label: "Open Workbench", href: project.href },
      });
      return;
    }
    toast({
      title: `Published with the ${template.name} template`,
      action: { label: "View page", href: view.publicHref },
    });
  }

  return (
    <div className={cx(templateFontVariables, "flex flex-col lg:h-dvh", className)}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 sm:px-5 lg:flex-nowrap lg:px-7 lg:py-5.5">
        <h1 className="basis-full font-serif text-40 leading-none lg:flex-1 lg:basis-auto">Portfolio generator</h1>
        <Button variant="outline" size="md" onClick={exportPdf}>
          Export PDF
        </Button>
        <Button variant="primary" size="md" onClick={publish}>
          Publish web portfolio
        </Button>
      </header>

      <div
        className={cx(
          "grid min-h-0 flex-1 grid-cols-1",
          "lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_minmax(0,1fr)]",
          "xl:grid-cols-[220px_minmax(0,1fr)_300px] xl:grid-rows-[minmax(0,1fr)]",
        )}
      >
        <GeneratorFiles
          project={project}
          projects={view.projects}
          files={view.files}
          heroId={view.hero?.id ?? null}
          className={cx(
            "order-3 border-t border-line p-4 sm:p-5",
            "lg:order-none lg:col-start-2 lg:row-start-2 lg:overflow-y-auto lg:border-l",
            "xl:col-start-1 xl:row-start-1 xl:border-t-0 xl:border-r xl:border-l-0",
          )}
        />

        <div
          className={cx(
            "order-1 flex min-w-0 items-center-safe justify-center bg-paper-2 pattern-dots px-4 py-8 sm:p-7",
            "lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:overflow-auto",
            "xl:col-start-2 xl:row-span-1",
          )}
        >
          <TemplatePreview
            template={template}
            title={project.title}
            kicker={view.kicker}
            body={view.body}
            heroColor={heroColor}
            garment={project.garment}
            supporting={supporting}
          />
        </div>

        <aside
          aria-label="Templates"
          className={cx(
            "order-2 flex flex-col gap-3 border-t border-line p-4 sm:p-5",
            "lg:order-none lg:col-start-2 lg:row-start-1 lg:overflow-y-auto lg:border-t-0 lg:border-l",
            "xl:col-start-3",
          )}
        >
          <TemplatePicker
            templates={TEMPLATES}
            value={template.id}
            onChange={setTemplateId}
            projectColor={project.color}
          />
        </aside>
      </div>
    </div>
  );
}
