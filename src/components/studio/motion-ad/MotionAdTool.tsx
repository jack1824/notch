"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { saveMotionAd } from "@/app/studio/tools/motion-ad/actions";
import { MotionPreview, type MotionPreviewProps } from "@/components/motion/MotionPreview";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { MotionAdView } from "@/lib/data/studio";
import { FPS } from "@/lib/motion/camera";
import { OUTPUT_SIZE, videoFileName, type VideoType } from "@/lib/motion/formats";
import type { MotionAdPhoto } from "@/lib/motion/photos";
import { settle } from "@/lib/saving";
import { AdSettings } from "./AdSettings";
import { AdStage } from "./AdStage";
import { MirrorPreview } from "./MirrorPreview";
import { paintAdText, loadOverlayFonts } from "./overlay-paint";
import { recordAd, recordingType, RecordingError } from "./recorder";
import { ReelComingSoon } from "./ReelComingSoon";
import { RenderPanel, type RenderState } from "./RenderPanel";
import type { AdScene, SceneLook } from "./scene";
import { assetSettingsOf, initialSettings, shortTitle, type AdSettingsState } from "./settings";
import { SourcePane } from "./SourcePane";
import { useAdScene } from "./useAdScene";
import { useAdSource } from "./useAdSource";
import { useReducedMotion } from "./useReducedMotion";

// The 3D motion ad tool (docs/SCREENS.md §9, MotionAd.dc.html): a header with the mode, then
// the source, the preview on its dark stage and the settings.
//
// How it works: the student picks or uploads a photo; Depth Anything finds its depth in a
// Web Worker (src/lib/depth); a three.js scene draws the photo on a plane lifted by the depth
// and films it along the camera move (./scene.ts, src/lib/motion/camera.ts), with the text
// over it. Every setting shows in that preview at once. "Render video" plays the ad once
// while MediaRecorder records the canvas (./recorder.ts), then the video is saved to the
// project as a generated asset (./actions.ts) and offered as a download. Before a photo is
// chosen the stage shows the CSS sketch of the ad (MotionPreview).
//
// From xl (1280) it is the mockup's three panes, filling the viewport, each scrolling on its
// own. From lg (1024) to xl the source sits over the stage as a compact block, the two
// scroll together on short screens, and the settings keep their column. Below lg everything
// stacks: the source, the preview, then "Edit settings", which opens the settings in a sheet,
// and the render controls. The sheet covers the stage, so a small copy of the preview is
// pinned at its top (SCREENS.md §9, "preview stays on top").
//
// The preview loops for as long as the page is open, so it can be paused (WCAG 2.2.2). With
// reduced motion it holds a still of the move (the end pose) until "Play preview". It draws
// at the video's 30 fps, not the screen's 60 or 120, and not at all while the stage is out of
// view (unless the phone sheet's copy is showing it), to spare a phone's battery.
//
// If the browser takes the WebGL context away, the stage says the preview stopped and offers
// to restart it (a fresh canvas and scene); a recording under way stops.

type Mode = "photo" | "lookbook";

const MODES: readonly { value: Mode; label: string }[] = [
  { value: "photo", label: "From one photo" },
  { value: "lookbook", label: "Reel from lookbook" },
];

/** The loop position of the reduced-motion still: halfway, the move's end pose. */
const POSTER = 0.5;

/** The least time between two preview frames: the video's frame rate, with a little slack for the screen's timing. */
const FRAME_GAP_MS = 1000 / FPS - 4;

/** What a finished recording keeps, to save it (again, after a failure). */
interface Rendered {
  blob: Blob;
  type: VideoType;
  fileName: string;
  url: string;
  settings: AdSettingsState;
}

function noSubscription() {
  return () => {};
}

export interface MotionAdToolProps {
  view: MotionAdView;
  /** The project's stored photos, to make the ad from. */
  photos: MotionAdPhoto[];
  className?: string;
}

export function MotionAdTool({ view, photos, className }: MotionAdToolProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode>("photo");
  const [settings, setSettings] = useState<AdSettingsState>(() => initialSettings(view.defaultText));
  const reduced = useReducedMotion();
  // null until the student presses play or pause: then the preview plays unless motion is reduced.
  const [userPlaying, setUserPlaying] = useState<boolean | null>(null);
  const playing = userPlaying ?? !reduced;
  const posterHeld = userPlaying === null && reduced;

  // Held here, not in the source pane, so it survives a look at "Reel from lookbook".
  const { photo, status, source, problem, chooseFile, chooseProjectPhoto, retry } = useAdSource();
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  // A new key gives the stage a fresh canvas (and so a fresh scene) after a lost context.
  const [canvasKey, setCanvasKey] = useState(0);
  const look = useMemo<SceneLook>(
    () => ({ move: settings.move, depth: settings.depth, format: settings.format, length: settings.length }),
    [settings.move, settings.depth, settings.format, settings.length],
  );
  const { scene, failed: sceneFailed, lost } = useAdScene(canvas, source, look);
  const live = scene !== null && !lost && status.phase === "ready";

  const [render, setRender] = useState<RenderState>({ phase: "idle" });
  const [still, setStill] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const rendered = useRef<Rendered | null>(null);
  // Where the preview's loop is, 0 to 1; kept across pauses and length changes.
  const loopAt = useRef(0);
  // Whether any of the stage's canvas is on screen.
  const stageInView = useRef(true);
  // The preview's loop, or the recorder, is drawing every frame: then nothing else draws.
  const looping = useRef(false);
  const recorderDraws = useRef(false);
  const [fontsReady, setFontsReady] = useState(false);
  const canRecord = useSyncExternalStore(noSubscription, () => recordingType() !== null, () => true);

  const { project } = view;
  const projectName = shortTitle(project.title);
  const recording = render.phase === "rendering";
  const title = settings.text.trim();

  useEffect(() => {
    let current = true;
    void loadOverlayFonts().then(() => {
      if (current) setFontsReady(true);
    });
    return () => {
      current = false;
    };
  }, []);

  /** Draws the frame the preview holds, unless the loop or the recorder is drawing every frame. */
  const drawHeld = useCallback(
    (target: AdScene, length: number) => {
      if (looping.current || recorderDraws.current) return;
      target.render((posterHeld ? POSTER : loopAt.current) * length);
    },
    [posterHeld],
  );

  // The settings, the text and the photo, into the scene; drawn at once when nothing loops
  // (and again when a lost context comes back).
  useEffect(() => {
    if (!scene || lost) return;
    scene.setLook(look);
    paintAdText(scene, { title, subtitle: view.subtitle, credit: settings.credit, format: look.format });
    drawHeld(scene, look.length);
  }, [scene, lost, source, look, title, view.subtitle, settings.credit, drawHeld, fontsReady]);

  // Whether the stage is on screen: off it, the loop keeps time but draws nothing.
  useEffect(() => {
    if (!canvas || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      stageInView.current = entry.isIntersecting;
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      stageInView.current = true;
    };
  }, [canvas]);

  // The preview's loop, while it plays (and not while the recorder drives the scene), at the
  // video's frame rate.
  useEffect(() => {
    if (!scene || !live || !playing || recording) return;
    const length = settings.length;
    looping.current = true;
    let frame = 0;
    let last = performance.now();
    let drawn = Number.NEGATIVE_INFINITY;
    const tick = (now: number) => {
      loopAt.current = (loopAt.current + (now - last) / 1000 / length) % 1;
      last = now;
      frame = requestAnimationFrame(tick);
      if (now - drawn < FRAME_GAP_MS) return;
      if (!stageInView.current && !scene.mirrored) return;
      drawn = now;
      scene.render(loopAt.current * length);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      looping.current = false;
    };
  }, [scene, live, playing, recording, settings.length]);

  // A recording needs the context: stop it if the browser takes it away.
  useEffect(() => {
    if (lost) abort.current?.abort("lost");
  }, [lost]);

  // A hidden tab stops drawing, which would stall the recording: stop and say why.
  useEffect(() => {
    if (!recording) return;
    const onHide = () => {
      if (document.hidden) abort.current?.abort("hidden");
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [recording]);

  // Stop a recording when the tool goes (another project, another page).
  useEffect(() => () => abort.current?.abort("left"), []);

  // Release the finished video's object URL when a new one replaces it and when the tool goes.
  const doneUrl = render.phase === "done" ? render.url : null;
  useEffect(() => {
    if (!doneUrl) return;
    return () => URL.revokeObjectURL(doneUrl);
  }, [doneUrl]);

  function chooseMode(next: Mode) {
    // The other mode takes the stage away, so a recording in progress stops.
    if (next !== mode) abort.current?.abort("left");
    setMode(next);
  }

  function update(patch: Partial<AdSettingsState>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function restartPreview() {
    setCanvasKey((key) => key + 1);
  }

  function togglePlay() {
    // Playing from the still starts where the still is.
    if (posterHeld) loopAt.current = POSTER;
    setUserPlaying(!playing);
  }

  const drawMirrorFrame = useCallback(() => {
    if (scene) drawHeld(scene, settings.length);
  }, [scene, drawHeld, settings.length]);

  const blocked = !photo
    ? "Choose a photo first: the ad is made from it."
    : sceneFailed
      ? "This browser cannot draw the 3D preview, so it cannot render the video."
      : lost
        ? "The preview stopped drawing. Restart it to render the video."
        : !live
        ? status.phase === "error"
          ? status.canRetry
            ? "Try that photo again, or choose another."
            : "This browser cannot find depth in a photo, so it cannot render the video."
          : "The video can render once the depth is found."
        : !canRecord
          ? "This browser cannot record video. Try Chrome, Edge or Safari."
          : null;

  async function save(video: Rendered) {
    setRender((current) =>
      current.phase === "done" && current.url === video.url ? { ...current, save: { state: "saving" } } : current,
    );
    const form = new FormData();
    form.set("file", new File([video.blob], video.fileName, { type: video.type }));
    form.set("projectId", project.id);
    form.set("settings", JSON.stringify(assetSettingsOf(video.settings)));
    const result = await settle(saveMotionAd(form));
    setRender((current) =>
      current.phase === "done" && current.url === video.url
        ? {
            ...current,
            save: result.ok
              ? { state: "saved", workbenchHref: result.value.workbenchHref }
              : { state: "failed", error: result.error },
          }
        : current,
    );
  }

  async function renderVideo() {
    if (blocked || !scene || recording) return;
    const controller = new AbortController();
    abort.current = controller;
    const made = { ...settings };
    const length = made.length;
    if (reduced) {
      // The canvas keeps drawing for the recorder under a still, so nothing moves on screen.
      scene.render(POSTER * length);
      setStill(scene.canvas.toDataURL("image/jpeg", 0.9));
    }
    setRender({ phase: "rendering", seconds: 0, length });
    recorderDraws.current = true;
    let shown = -1;
    try {
      const video = await recordAd(
        scene,
        length,
        (seconds) => {
          // A few updates a second are plenty for the tape.
          const step = Math.floor(seconds * 4);
          if (step === shown) return;
          shown = step;
          setRender({ phase: "rendering", seconds, length });
        },
        controller.signal,
      );
      const url = URL.createObjectURL(video.blob);
      const finished: Rendered = {
        blob: video.blob,
        type: video.type,
        fileName: videoFileName(made.text.trim() || projectName, made.format, length, video.type),
        url,
        settings: made,
      };
      rendered.current = finished;
      setRender({
        phase: "done",
        url,
        fileName: finished.fileName,
        bytes: video.blob.size,
        type: video.type,
        size: OUTPUT_SIZE[made.format],
        length,
        save: { state: "saving" },
      });
      void save(finished);
    } catch (error) {
      setRender((current) => (current.phase === "rendering" ? { phase: "idle" } : current));
      if (controller.signal.aborted) {
        if (controller.signal.reason === "hidden") {
          toast({
            title: "Rendering stopped",
            description: "The tab was hidden, which pauses the recording. Keep this tab open while it renders.",
          });
        } else if (controller.signal.reason === "lost") {
          toast({
            title: "Rendering stopped",
            description: "The preview stopped drawing. Restart it, then render again.",
          });
        }
      } else {
        toast({ title: error instanceof RecordingError ? error.message : "The video did not render. Try again." });
      }
    } finally {
      recorderDraws.current = false;
      if (abort.current === controller) abort.current = null;
      setStill(null);
      // The recorder left its last frame on the canvas; a held preview goes back to its own.
      requestAnimationFrame(() => drawHeld(scene, length));
    }
  }

  function stopRendering() {
    abort.current?.abort("stopped");
  }

  function saveAgain() {
    if (rendered.current) void save(rendered.current);
  }

  // The CSS sketch of the ad, shown until there is a photo.
  const sketch: MotionPreviewProps = {
    garment: project.garment,
    color: project.color,
    title,
    subtitle: view.subtitle,
    move: settings.move,
    credit: settings.credit,
    lengthSeconds: settings.length,
    depth: settings.depth,
    format: settings.format,
    paused: !playing,
  };
  const playLabel = playing ? "Pause preview" : "Play preview";

  const panel = (className?: string) => (
    <RenderPanel
      render={render}
      blocked={blocked}
      length={settings.length}
      projectName={projectName}
      onRender={() => void renderVideo()}
      onStop={stopRendering}
      onSaveAgain={saveAgain}
      className={className}
    />
  );

  return (
    <div className={cx("flex flex-col lg:h-dvh", className)}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 sm:px-5 lg:flex-nowrap lg:px-7 lg:py-5.5">
        <h1 className="basis-full font-serif text-40 leading-none sm:flex-1 sm:basis-auto">3D motion ad</h1>
        <SegmentedControl aria-label="Mode" options={MODES} value={mode} onValueChange={chooseMode} />
      </header>

      {mode === "photo" ? (
        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
          <div className="flex min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto xl:flex-row">
            <SourcePane
              project={project}
              projects={view.projects}
              photos={photos}
              photo={photo}
              status={status}
              problem={problem}
              depth={source?.depth ?? null}
              onChooseFile={chooseFile}
              onChooseProjectPhoto={(stored) => void chooseProjectPhoto(stored)}
              onRetry={() => void retry()}
              locked={recording}
            />

            <AdStage
              sketch={sketch}
              photo={photo}
              status={status}
              live={live}
              failed={sceneFailed}
              lost={lost}
              onRestart={restartPreview}
              canvasKey={canvasKey}
              canvasRef={setCanvas}
              settings={settings}
              title={title}
              playing={playing}
              onTogglePlay={togglePlay}
              recording={recording}
              still={still}
            />

            <div className="flex flex-col gap-3 px-4 pt-4 sm:mx-auto sm:w-full sm:max-w-[400px] sm:px-0 sm:pt-5 lg:hidden">
              <Sheet
                title="Settings"
                trigger={
                  <Button variant="outline" size="lg" className="w-full" disabled={recording}>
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
                  {live && scene ? (
                    <MirrorPreview scene={scene} format={settings.format} onReady={drawMirrorFrame} />
                  ) : (
                    <MotionPreview {...sketch} size="xs" caption={false} />
                  )}
                  {/* The wrapper places it; the button keeps touch-target's own positioning. */}
                  <span className={cx("absolute right-3 bottom-3", live ? "" : "motion-reduce:hidden")}>
                    <Button
                      variant="onDarkOutline"
                      size="sm"
                      icon={playing ? Pause : Play}
                      aria-label={playLabel}
                      onClick={togglePlay}
                    />
                  </span>
                </div>
                <AdSettings settings={settings} onChange={update} locked={recording} />
                <SheetClose asChild>
                  <Button variant="primary" size="lg" className="mt-2 w-full">
                    Done
                  </Button>
                </SheetClose>
              </Sheet>
              {panel()}
            </div>
          </div>

          <aside
            aria-label="Settings"
            className="hidden w-[320px] shrink-0 flex-col gap-4.5 overflow-y-auto border-l border-line p-5 lg:flex"
          >
            <AdSettings settings={settings} onChange={update} locked={recording} />
            {panel("mt-auto pt-2")}
          </aside>
        </div>
      ) : (
        <ReelComingSoon className="lg:min-h-0 lg:flex-1" />
      )}
    </div>
  );
}
