"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { MotionPreview, type MotionPreviewProps } from "@/components/motion/MotionPreview";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { MotionAdView } from "@/lib/data/studio";
import { AdSettings } from "./AdSettings";
import { ReelComingSoon } from "./ReelComingSoon";
import { initialSettings, renderDescription, type AdSettingsState } from "./settings";
import { SourcePane, type ChosenPhoto } from "./SourcePane";

// The 3D motion ad tool (docs/SCREENS.md §9, MotionAd.dc.html): a header with the mode, then
// the source, the preview on its dark stage and the settings. Every setting shows in the
// preview at once. The preview is the CSS and GSAP parallax (MotionPreview); the depth-based
// render comes in M7, so "Render video" says what it will do.
//
// From xl (1280) it is the mockup's three panes, filling the viewport, each scrolling on its
// own. From lg (1024) to xl the sidebar leaves too little room for three (the stage would
// be 216px wide at 1024), so the source sits over the stage as a compact block, the two
// scroll together on short screens (the preview is never cut), and the settings keep their
// column. Below lg everything stacks: the source, the preview, then "Edit settings", which
// opens the settings in a sheet, and "Render video". The sheet covers the stage, so a small
// copy of the preview is pinned at its top: every setting still shows at once while the
// settings scroll under it (SCREENS.md §9, "preview stays on top").
//
// The preview loops for as long as the page is open, so it can be paused (WCAG 2.2.2); the
// sheet's copy follows the same setting and has its own control. With reduced motion the
// preview is already still and the controls are hidden.

type Mode = "photo" | "lookbook";

const MODES: readonly { value: Mode; label: string }[] = [
  { value: "photo", label: "From one photo" },
  { value: "lookbook", label: "Reel from lookbook" },
];

export interface MotionAdToolProps {
  view: MotionAdView;
  className?: string;
}

export function MotionAdTool({ view, className }: MotionAdToolProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>("photo");
  const [settings, setSettings] = useState<AdSettingsState>(() => initialSettings(view.defaultText));
  // Held here, not in the source pane, so it survives a look at "Reel from lookbook".
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [paused, setPaused] = useState(false);
  const { project } = view;
  const pauseLabel = paused ? "Play preview" : "Pause preview";

  // What both previews show: the project and every setting.
  const preview: MotionPreviewProps = {
    garment: project.garment,
    color: project.color,
    title: settings.text.trim(),
    subtitle: view.subtitle,
    move: settings.move,
    credit: settings.credit,
    lengthSeconds: settings.length,
    depth: settings.depth,
    format: settings.format,
    paused,
  };

  // Release the chosen photo's object URL when it is replaced and when the tool goes (the
  // page, or a switch to another project, which remounts it).
  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  function choosePhoto(file: File) {
    setPhoto({ url: URL.createObjectURL(file), name: file.name });
  }

  function update(patch: Partial<AdSettingsState>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function renderVideo() {
    toast({ title: "Video rendering is coming soon", description: renderDescription(settings, project.title) });
  }

  return (
    <div className={cx("flex flex-col lg:h-dvh", className)}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 sm:px-5 lg:flex-nowrap lg:px-7 lg:py-5.5">
        <h1 className="basis-full font-serif text-40 leading-none sm:flex-1 sm:basis-auto">3D motion ad</h1>
        <SegmentedControl aria-label="Mode" options={MODES} value={mode} onValueChange={setMode} />
      </header>

      {mode === "photo" ? (
        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
          <div className="flex min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto xl:flex-row">
            <SourcePane project={project} projects={view.projects} photo={photo} onChoosePhoto={choosePhoto} />

            <div
              data-surface="dark"
              className="flex flex-col items-center gap-4 bg-night px-4 py-6 sm:py-8 lg:flex-1 lg:justify-center-safe lg:px-6 xl:min-h-0 xl:overflow-auto"
            >
              <MotionPreview {...preview} size="fit" />
              <Button
                variant="onDarkOutline"
                size="sm"
                icon={paused ? Play : Pause}
                onClick={() => setPaused((on) => !on)}
                className="shrink-0 motion-reduce:hidden"
              >
                {pauseLabel}
              </Button>
            </div>

            <div className="flex flex-col gap-3 px-4 pt-4 sm:mx-auto sm:w-full sm:max-w-[400px] sm:px-0 sm:pt-5 lg:hidden">
              <Sheet
                title="Settings"
                trigger={
                  <Button variant="outline" size="lg" className="w-full">
                    Edit settings
                  </Button>
                }
              >
                {/* Pinned to the sheet's top edge as the settings scroll under it: sticky
                    offsets count from inside the sheet's padding (12px on top and 20px at the
                    sides on phones, 24px all round from md), so the band reaches past it. */}
                <div
                  data-surface="dark"
                  className="sticky -top-3 z-10 -mx-5 flex justify-center bg-night px-14 py-3 md:-top-6 md:-mx-6"
                >
                  <MotionPreview {...preview} size="xs" caption={false} />
                  {/* The wrapper places it; the button keeps touch-target's own positioning. */}
                  <span className="absolute right-3 bottom-3 motion-reduce:hidden">
                    <Button
                      variant="onDarkOutline"
                      size="sm"
                      icon={paused ? Play : Pause}
                      aria-label={pauseLabel}
                      onClick={() => setPaused((on) => !on)}
                    />
                  </span>
                </div>
                <AdSettings settings={settings} onChange={update} />
                <SheetClose asChild>
                  <Button variant="primary" size="lg" className="mt-2 w-full">
                    Done
                  </Button>
                </SheetClose>
              </Sheet>
              <Button variant="primary" size="lg" className="w-full" onClick={renderVideo}>
                Render video
              </Button>
            </div>
          </div>

          <aside
            aria-label="Settings"
            className="hidden w-[320px] shrink-0 flex-col gap-4.5 overflow-y-auto border-l border-line p-5 lg:flex"
          >
            <AdSettings settings={settings} onChange={update} />
            <Button variant="primary" size="lg" className="mt-auto w-full shrink-0" onClick={renderVideo}>
              Render video
            </Button>
          </aside>
        </div>
      ) : (
        <ReelComingSoon className="lg:min-h-0 lg:flex-1" />
      )}
    </div>
  );
}
