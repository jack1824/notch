"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MotionPreviewProps } from "@/components/motion/MotionPreview";
import { AdStage } from "@/components/studio/motion-ad/AdStage";
import { DepthTile } from "@/components/studio/motion-ad/DepthTile";
import { MirrorPreview } from "@/components/studio/motion-ad/MirrorPreview";
import { RenderPanel, type RenderState, type SaveState } from "@/components/studio/motion-ad/RenderPanel";
import type { AdScene } from "@/components/studio/motion-ad/scene";
import { FORMAT_OPTIONS, initialSettings } from "@/components/studio/motion-ad/settings";
import type { ChosenPhoto, SourceStatus } from "@/components/studio/motion-ad/useAdSource";
import { PdfExportButton } from "@/components/studio/pdf/PdfExportButton";
import type { PdfFile } from "@/components/studio/pdf/exportPdf";
import { OptionGroup } from "@/components/ui/OptionGroup";
import type { DepthMap } from "@/lib/depth/client";
import { COLORS, ID } from "@/lib/mock";
import { SAVE_FAILED } from "@/lib/saving";
import type { AdFormat } from "@/lib/types";
import { TEST_PHOTO } from "./demo-pictures";

// The motion ad's parts and the PDF export button on /dev/components (M7; docs/SCREENS.md
// §9, MotionAd.dc.html): the dark stage in each state before the 3D preview runs, the depth
// tile through the model download, the render panel through rendering and saving, the
// phone sheet's pinned copy of the preview, and "Export PDF". The live 3D scene needs a
// depth map from the model, so it is only in the tool (/studio/tools/motion-ad); here a
// generated test photo stands in, and nothing is saved.

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-15 font-semibold">{title}</h3>
        {note ? <p className="max-w-[640px] text-13 text-chalk">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-13 text-chalk">{label}</p>
      {children}
    </div>
  );
}

const PHOTO: ChosenPhoto = { key: 1, url: TEST_PHOTO, name: "Test photo of a printed dress", projectPhotoId: null };

/** The depth model as the worker reports it: 50.6 MB the first time (WebGPU). */
const MODEL_BYTES = 50_600_000;

// --- AdStage -------------------------------------------------------------------------------

const STAGE_STATES = [
  { value: "sketch", label: "No photo yet" },
  { value: "model", label: "Downloading the model" },
  { value: "depth", label: "Finding depth" },
  { value: "failed", label: "No 3D here" },
  { value: "lost", label: "Preview stopped" },
] as const;

type StageState = (typeof STAGE_STATES)[number]["value"];

function stageProps(state: StageState): { photo: ChosenPhoto | null; status: SourceStatus; failed: boolean; lost: boolean } {
  switch (state) {
    case "sketch":
      return { photo: null, status: { phase: "none" }, failed: false, lost: false };
    case "model":
      return {
        photo: PHOTO,
        status: { phase: "model", device: "webgpu", bytes: MODEL_BYTES, loaded: 19_000_000, cached: false },
        failed: false,
        lost: false,
      };
    case "depth":
      return { photo: PHOTO, status: { phase: "compute" }, failed: false, lost: false };
    case "failed":
      return { photo: PHOTO, status: { phase: "ready" }, failed: true, lost: false };
    case "lost":
      return { photo: PHOTO, status: { phase: "ready" }, failed: false, lost: true };
  }
}

function AdStageDemo() {
  const [state, setState] = useState<StageState>("sketch");
  const [format, setFormat] = useState<AdFormat>("reel");
  const [playing, setPlaying] = useState(true);
  const settings = { ...initialSettings("Monsoon"), format };
  const sketch: MotionPreviewProps = {
    garment: "dress",
    color: COLORS.madderRed.hex,
    title: settings.text,
    subtitle: "Aditi Rao, textile design",
    move: settings.move,
    credit: settings.credit,
    lengthSeconds: settings.length,
    depth: settings.depth,
    format,
    paused: !playing,
  };

  return (
    <Group
      title="Stage"
      note="Before a photo, the CSS sketch of the ad plays, and pauses on request. With a photo, the photo holds the frame while the depth is found, and a short line says what is happening. Restart the preview brings back the photo while the scene is made again."
    >
      <div className="flex flex-wrap gap-x-10 gap-y-4">
        <div className="flex flex-col gap-2">
          <span className="text-14 font-semibold">State</span>
          <OptionGroup aria-label="Stage state" options={STAGE_STATES} value={state} onValueChange={setState} className="flex-wrap" />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-14 font-semibold">Format</span>
          <OptionGroup aria-label="Format" options={FORMAT_OPTIONS} value={format} onValueChange={setFormat} />
        </div>
      </div>
      <div className="flex min-h-[640px] max-w-[760px] flex-col border border-line">
        <AdStage
          {...stageProps(state)}
          sketch={sketch}
          live={false}
          onRestart={() => setState("depth")}
          canvasKey={0}
          canvasRef={() => undefined}
          settings={settings}
          title={settings.text}
          playing={playing}
          onTogglePlay={() => setPlaying((current) => !current)}
          recording={false}
          still={null}
          className="flex-1"
        />
      </div>
    </Group>
  );
}

// --- DepthTile -----------------------------------------------------------------------------

/** The dress outline (GARMENT_PATHS.dress) as a polygon, its neck curve as one point. */
const DRESS_POLYGON: readonly (readonly [number, number])[] = [
  [38, 8], [50, 13], [62, 8], [74, 14], [84, 40], [74, 44], [68, 32], [70, 58],
  [88, 132], [12, 132], [30, 58], [32, 32], [26, 44], [16, 40], [26, 14],
];

function inDress(x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = DRESS_POLYGON.length - 1; i < DRESS_POLYGON.length; j = i++) {
    const [xi, yi] = DRESS_POLYGON[i];
    const [xj, yj] = DRESS_POLYGON[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * A made-up depth map of the test photo (lighter is closer): the dress standing in front of
 * the wall, rounded toward its middle, and the floor coming toward the camera. 160 x 200,
 * the photo's own drawing units, each pixel sampled four times for soft edges.
 */
function demoDepth(): DepthMap {
  const width = 160;
  const height = 200;
  const data = new Uint8Array(width * height);
  const background = (y: number) => (y >= 166 ? 70 + (y - 166) * 2.5 : 38 + y * 0.08);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
        // The dress sits at (30, 32) in the photo (demo-pictures.ts).
        const dx = x + sx - 30;
        const dy = y + sy - 32;
        sum += inDress(dx, dy) ? 165 + 75 * (1 - Math.min(1, Math.abs(dx - 50) / 42)) : background(y + sy);
      }
      data[y * width + x] = Math.round(sum / 4);
    }
  }
  return { data, width, height, device: "webgpu" };
}

const DEPTH_STATES: { label: string; status: SourceStatus }[] = [
  { label: "No photo yet", status: { phase: "none" } },
  { label: "Getting ready", status: { phase: "reading" } },
  {
    label: "Downloading the model, the first time",
    status: { phase: "model", device: "webgpu", bytes: MODEL_BYTES, loaded: 19_000_000, cached: false },
  },
  {
    label: "Loading the model from this browser",
    status: { phase: "model", device: "webgpu", bytes: MODEL_BYTES, loaded: 41_000_000, cached: true },
  },
  { label: "Finding depth", status: { phase: "compute" } },
  { label: "No depth", status: { phase: "error", message: "No depth yet", canRetry: true } },
];

function DepthTileDemo() {
  const [depth] = useState(demoDepth);
  return (
    <Group
      title="Depth tile"
      note="200px tall in the source column from 1280px, where the download shows its size; 96px below that, where it shows a share."
    >
      <ul className="flex flex-wrap gap-x-6 gap-y-8">
        {DEPTH_STATES.map(({ label, status }) => (
          <li key={label} className="flex w-[200px] flex-col gap-3">
            <span className="text-13 text-chalk">{label}</span>
            <DepthTile status={status} depth={null} className="h-24 xl:h-[200px]" />
          </li>
        ))}
        <li className="flex w-[200px] flex-col gap-3">
          <span className="text-13 text-chalk">Found, lighter is closer</span>
          <DepthTile status={{ phase: "ready" }} depth={depth} className="h-24 xl:h-[200px]" />
        </li>
      </ul>
    </Group>
  );
}

// --- RenderPanel ---------------------------------------------------------------------------

const PROJECT_NAME = "Monsoon";
const WORKBENCH_HREF = `/studio/workbench/${ID.project.monsoon}`;
// An empty file: "Download video" here saves nothing worth keeping.
const DEMO_VIDEO_URL = "data:video/mp4;base64,";

function done(save: SaveState, type: "video/mp4" | "video/webm" = "video/mp4", length = 10): RenderState {
  return {
    phase: "done",
    url: DEMO_VIDEO_URL,
    fileName: `monsoon-reel-${length}s.${type === "video/mp4" ? "mp4" : "webm"}`,
    bytes: type === "video/mp4" ? 4_380_000 : 3_120_000,
    type,
    size: { width: 720, height: 1280 },
    length,
    save,
  };
}

const RENDER_STATES: { label: string; render: RenderState; blocked: string | null }[] = [
  {
    label: "Blocked until there is a photo",
    render: { phase: "idle" },
    blocked: "Choose a photo first: the ad is made from it.",
  },
  { label: "Rendering, 4 of 10 s", render: { phase: "rendering", seconds: 4.2, length: 10 }, blocked: null },
  { label: "Ready, saving to the project", render: done({ state: "saving" }), blocked: null },
  { label: "Ready and saved", render: done({ state: "saved", workbenchHref: WORKBENCH_HREF }), blocked: null },
  { label: "Ready, not saved", render: done({ state: "failed", error: SAVE_FAILED }), blocked: null },
  {
    label: "A WebM, from a browser without MP4",
    render: done({ state: "saved", workbenchHref: WORKBENCH_HREF }, "video/webm"),
    blocked: null,
  },
];

/** Runs through the steps on its own clock: six seconds of rendering, then saving, then saved. */
function LiveRenderPanel() {
  const LENGTH = 6;
  const [render, setRender] = useState<RenderState>({ phase: "idle" });
  const ticker = useRef<number | null>(null);
  const saver = useRef<number | null>(null);

  function clear() {
    if (ticker.current !== null) window.clearInterval(ticker.current);
    if (saver.current !== null) window.clearTimeout(saver.current);
    ticker.current = null;
    saver.current = null;
  }

  useEffect(() => clear, []);

  function start() {
    clear();
    const startedAt = performance.now();
    setRender({ phase: "rendering", seconds: 0, length: LENGTH });
    ticker.current = window.setInterval(() => {
      const seconds = (performance.now() - startedAt) / 1000;
      if (seconds < LENGTH) {
        setRender({ phase: "rendering", seconds, length: LENGTH });
        return;
      }
      clear();
      setRender(done({ state: "saving" }, "video/mp4", LENGTH));
      saver.current = window.setTimeout(
        () => setRender(done({ state: "saved", workbenchHref: WORKBENCH_HREF }, "video/mp4", LENGTH)),
        1200,
      );
    }, 200);
  }

  function stop() {
    clear();
    setRender({ phase: "idle" });
  }

  return (
    <RenderPanel
      render={render}
      blocked={null}
      length={LENGTH}
      projectName={PROJECT_NAME}
      onRender={start}
      onStop={stop}
      onSaveAgain={() => undefined}
    />
  );
}

function RenderPanelDemo() {
  return (
    <Group
      title="Render panel"
      note="In the settings column (280px from 1024px). One button serves every step, so focus stays on it; one polite line announces each step. Download video gives an empty demo file here."
    >
      <div className="grid gap-x-12 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
        <Example label="Press Render video: six seconds, then saved">
          <div className="w-full max-w-[280px]">
            <LiveRenderPanel />
          </div>
        </Example>
        {RENDER_STATES.map(({ label, render, blocked }) => (
          <Example key={label} label={label}>
            <div className="w-full max-w-[280px]">
              <RenderPanel
                render={render}
                blocked={blocked}
                length={10}
                projectName={PROJECT_NAME}
                onRender={() => undefined}
                onStop={() => undefined}
                onSaveAgain={() => undefined}
              />
            </div>
          </Example>
        ))}
      </div>
    </Group>
  );
}

// --- MirrorPreview -------------------------------------------------------------------------

interface StillScene {
  addMirror: (mirror: HTMLCanvasElement) => void;
  removeMirror: (mirror: HTMLCanvasElement) => void;
  /** Draws the test photo into every mirror, cropped to fill it, as the scene's frame would be. */
  paint: () => void;
}

/**
 * A stand-in for the 3D scene (./scene.ts), which needs a photo's depth from the model: it
 * keeps the mirrors as the scene does and paints one still frame of the test photo into them.
 */
function stillScene(src: string): StillScene {
  const mirrors = new Set<HTMLCanvasElement>();
  let photo: HTMLImageElement | null = null;

  function draw() {
    if (!photo) return;
    for (const mirror of mirrors) {
      const context = mirror.getContext("2d");
      if (!context) continue;
      const scale = Math.max(mirror.width / photo.naturalWidth, mirror.height / photo.naturalHeight);
      const width = photo.naturalWidth * scale;
      const height = photo.naturalHeight * scale;
      context.drawImage(photo, (mirror.width - width) / 2, (mirror.height - height) / 2, width, height);
    }
  }

  return {
    addMirror: (mirror) => void mirrors.add(mirror),
    removeMirror: (mirror) => void mirrors.delete(mirror),
    paint() {
      if (!photo) {
        photo = new Image();
        photo.onload = draw;
        photo.src = src;
      } else if (photo.complete) {
        draw();
      }
    },
  };
}

function MirrorPreviewDemo() {
  const [scene] = useState(() => stillScene(TEST_PHOTO));
  // MirrorPreview only adds and removes itself as a mirror (the scene's copy target).
  const asScene = scene as unknown as AdScene;
  return (
    <Group
      title="Pinned preview"
      note="The small copy of the 3D preview pinned at the top of the phone settings sheet: 150px wide (120px on screens under 780px tall), drawn at twice that for a sharp copy. A still frame of the test photo stands in for the scene."
    >
      <div className="flex flex-wrap gap-x-10 gap-y-8">
        {(["reel", "square"] as const).map((format) => (
          <Example key={format} label={format === "reel" ? "Reel and Story, 9:16" : "Square, 1:1"}>
            <div data-surface="dark" className="flex w-[278px] justify-center bg-night px-14 py-3">
              <MirrorPreview scene={asScene} format={format} onReady={scene.paint} />
            </div>
          </Example>
        ))}
      </div>
    </Group>
  );
}

// --- PdfExportButton -----------------------------------------------------------------------

/** A one-page PDF that says where it came from, built by hand so the demo needs no project. */
function demoPdfBlob(): Blob {
  const lines = ["A demo PDF from /dev/components.", "The real ones come from the generator and the tech pack builder."];
  const stream = `BT /F1 12 Tf 56 780 Td ${lines.map((line) => `(${line}) Tj`).join(" 0 -18 Td ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([body], { type: "application/pdf" });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function makeDemoPdf(fileName: string): Promise<PdfFile> {
  await wait(1200);
  return { blob: demoPdfBlob(), fileName, note: "A demo file from /dev/components." };
}

async function failToMakePdf(): Promise<PdfFile> {
  await wait(800);
  throw new Error("The demo PDF is made to fail.");
}

function PdfExportDemo() {
  return (
    <Group
      title="PDF export button"
      note="One press makes the PDF in the browser and downloads it. While it works the button reads Making PDF at the same width and ignores more presses; then a toast names the file, or says it was not made."
    >
      <div className="flex flex-wrap gap-x-12 gap-y-8">
        <Example label="Outline, md: the generator's">
          <div>
            <PdfExportButton label="Export PDF" make={() => makeDemoPdf("monsoon-portfolio-demo.pdf")} />
          </div>
        </Example>
        <Example label="Primary, md: the tech pack builder's">
          <div>
            <PdfExportButton
              label="Export tech pack PDF"
              variant="primary"
              make={() => makeDemoPdf("monsoon-tech-pack-demo.pdf")}
            />
          </div>
        </Example>
        <Example label="The PDF is not made">
          <div>
            <PdfExportButton label="Export PDF" make={failToMakePdf} />
          </div>
        </Example>
      </div>
    </Group>
  );
}

export function MotionAdSection() {
  return (
    <section aria-labelledby="motion-ad-section-title" className="flex flex-col gap-12">
      <h2 id="motion-ad-section-title" className="font-serif text-34">
        Motion ad and PDF export
      </h2>
      <AdStageDemo />
      <DepthTileDemo />
      <RenderPanelDemo />
      <MirrorPreviewDemo />
      <PdfExportDemo />
    </section>
  );
}
