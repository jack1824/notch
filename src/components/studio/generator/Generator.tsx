"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chooseTemplate, publishProject } from "@/app/studio/actions";
import { exportProjectPdf } from "@/components/studio/pdf/exportPdf";
import { PdfExportButton } from "@/components/studio/pdf/PdfExportButton";
import { PublishedTemplateNote } from "@/components/studio/toolkit/portfolio/PublishedTemplateNote";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { GeneratorView } from "@/lib/data/studio";
import { settle } from "@/lib/saving";
import { templateById, TEMPLATES } from "@/lib/templates";
import type { TemplateId } from "@/lib/types";
import { templateFontVariables } from "./fonts";
import { GeneratorFiles } from "./GeneratorFiles";
import { TemplatePicker, type TemplateChoiceSource } from "./TemplatePicker";
import { TemplatePreview, type PreviewPicture } from "./TemplatePreview";

// The portfolio generator (docs/SCREENS.md §8, Generator.dc.html): a header with the two
// outputs, then the project's files, the live preview and the template picker.
//
// What it saves (src/app/studio/actions.ts): the template the student picks (chooseTemplate;
// a click saves at once, the arrow keys once they stop on one), "Publish web portfolio"
// (publishProject, which answers with the public page or says what is missing), and the
// photos added in the files pane (uploadImage, in GeneratorFiles). The preview changes at
// once; a save that fails says so in a toast.
//
// From 1280 (xl) it is the mockup's three panes, filling the viewport, each scrolling on its
// own. From 1024 (lg) to 1280 the Studio sidebar leaves too little room for three panes (the
// preview would shrink to 200px at 1024), so the files sit under the templates in the right
// column. Below 1024 everything stacks: preview, templates, files.

/** How long the arrow keys rest on a template before it is saved. */
const KEYS_SETTLE = 500;

/** What an action that never reached the store says. */

export interface GeneratorProps {
  view: GeneratorView;
  /** The template the page opens on: ?template= when valid, else the project's own. */
  initialTemplate: TemplateId;
  className?: string;
}

export function Generator({ view, initialTemplate, className }: GeneratorProps) {
  const { toast } = useToast();
  const [templateId, setTemplateId] = useState<TemplateId>(initialTemplate);
  const [publishing, setPublishing] = useState(false);
  const template = templateById(templateId);
  const { project } = view;
  const projectId = project.id;

  // The template choice to save: the one waiting for the keys to stop, and the project's own
  // (a ?template= link only previews another one).
  const pendingTemplate = useRef<TemplateId | null>(null);
  const savedTemplate = useRef<TemplateId>(project.template);
  const templateTimer = useRef<number | null>(null);

  const saveTemplate = useCallback(() => {
    if (templateTimer.current !== null) {
      window.clearTimeout(templateTimer.current);
      templateTimer.current = null;
    }
    const next = pendingTemplate.current;
    pendingTemplate.current = null;
    if (next === null || next === savedTemplate.current) return;
    const previous = savedTemplate.current;
    savedTemplate.current = next;
    void settle(chooseTemplate(projectId, next)).then((result) => {
      if (result.ok) return;
      // Not saved: choosing it again tries again.
      if (savedTemplate.current === next) savedTemplate.current = previous;
      toast({ title: result.error });
    });
  }, [projectId, toast]);

  // A choice still waiting for the keys goes now when the page is hidden or the generator
  // closes (another project, another page).
  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") saveTemplate();
    }
    window.addEventListener("pagehide", saveTemplate);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", saveTemplate);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      saveTemplate();
    };
  }, [saveTemplate]);

  function choose(id: TemplateId, source: TemplateChoiceSource) {
    setTemplateId(id);
    pendingTemplate.current = id;
    if (templateTimer.current !== null) window.clearTimeout(templateTimer.current);
    if (source === "click") saveTemplate();
    else templateTimer.current = window.setTimeout(saveTemplate, KEYS_SETTLE);
  }

  const hero = { color: view.hero?.color ?? project.color, src: view.hero?.src ?? null };
  // Two supporting pictures; a project with fewer shows its palette in the empty places. Color
  // tiles never repeat a color.
  const colors = new Set<string>();
  const supporting: PreviewPicture[] = [];
  for (const picture of view.supporting) {
    if (!picture.src && colors.has(picture.color)) continue;
    if (!picture.src) colors.add(picture.color);
    supporting.push({ key: picture.id, color: picture.color, src: picture.src });
  }
  for (const color of project.palette) {
    if (color.hex === hero.color || colors.has(color.hex)) continue;
    colors.add(color.hex);
    supporting.push({ key: `palette-${color.hex}`, color: color.hex, src: null });
  }

  async function publish() {
    if (publishing) return;
    setPublishing(true);
    // A template still waiting for the keys goes first.
    saveTemplate();
    const result = await settle(publishProject(projectId));
    setPublishing(false);
    if (result.ok) {
      toast({ title: "Published", action: { label: "View page", href: result.value.publicHref } });
    } else {
      // Refused for something the Workbench adds (a brief, a final look): link there.
      toast({
        title: result.error,
        action: view.missingToPublish.length > 0 ? { label: "Open Workbench", href: project.href } : undefined,
      });
    }
  }

  return (
    <div className={cx(templateFontVariables, "flex flex-col lg:h-dvh", className)}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 sm:px-5 lg:flex-nowrap lg:px-7 lg:py-5.5">
        <h1 className="basis-full font-serif text-40 leading-none lg:flex-1 lg:basis-auto">Portfolio generator</h1>
        {/* The PDF follows the template on screen, saved or not (src/components/studio/pdf). */}
        <PdfExportButton
          label="Export PDF"
          variant="outline"
          size="md"
          make={() => exportProjectPdf(projectId, templateId)}
        />
        <Button variant="primary" size="md" aria-disabled={publishing || undefined} onClick={publish}>
          {publishing ? "Publishing" : "Publish web portfolio"}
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
            hero={hero}
            garment={project.garment}
            supporting={supporting.slice(0, 2)}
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
            onChange={choose}
            projectColor={project.color}
          />
          {view.published && (
            <PublishedTemplateNote current={template.id} saved={project.template} publicHref={view.publicHref} />
          )}
        </aside>
      </div>
    </div>
  );
}
