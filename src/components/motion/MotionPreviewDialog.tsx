"use client";

import { useId, useState, type ReactElement } from "react";
import { Pause, Play, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/Button";
import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { CameraMove, Hex } from "@/lib/types";
import { FRAME_BOX, FRAME_CAPTION, FRAME_SIZES, FRAME_STACK } from "./frame";
import { CAMERA_MOVES } from "./moves";

// "Turn in 3D" on the homepage (docs/SCREENS.md §1): the garment as a motion ad, in a
// dialog, until the real 3D viewer exists. The stage and caption are the motion ad tool's
// (MotionAd.dc.html:41-57), the camera moves its settings (:62-67).
//
// Radix Dialog moves focus into the panel, traps it there and gives it back to the trigger
// on close; Escape and a click on the overlay close it. Open and close fade over 180ms on
// the Notch ease, and not at all with reduced motion. Radix keeps the panel mounted until
// a CSS animation ends, so the fade is a keyframe animation; the keyframes are hoisted into
// the document head once by React (the precedence prop), whichever dialog renders first.
//
// The preview (MotionPreview) and the camera-move control (SegmentedControl, with Radix
// ToggleGroup) only show once the dialog opens, so they load then, not with the page:
// pointing at or focusing the trigger starts the download, so they are usually there by the
// time it opens. Until they arrive the dialog holds their exact space (the frame, its
// caption line, the control's 42px), so it does not change size, and a failed download
// leaves that space and is tried again on the next open. The title, the text and Close are
// part of the dialog, so Radix still focuses Close on open.
//
// The preview loops while the dialog is open, so a small control in the stage's corner
// pauses it (WCAG 2.2.2); it takes no height, so the frame's fitted sizes still hold. With
// reduced motion the preview is still and the control is hidden.
//
// They load into state rather than through next/dynamic or React.lazy: Turbopack gives an
// import() inside next/dynamic chunks of its own, so the preload would fetch everything
// twice, and a lazy component shows its fallback for at least 300ms on first render (React's
// Suspense reveal throttle) even when its chunk is already here.

const FADE_KEYFRAMES =
  "@keyframes notch-dialog-in{from{opacity:0}}@keyframes notch-dialog-out{to{opacity:0}}";

const FADE =
  "motion-safe:data-[state=open]:animate-[notch-dialog-in_180ms_var(--ease-notch)] motion-safe:data-[state=closed]:animate-[notch-dialog-out_180ms_var(--ease-notch)]";

/** MotionPreview at size "fit" while it loads: a frame a shade off night, and its caption line. */
function FramePlaceholder() {
  return (
    <div aria-hidden="true" className={cx(FRAME_STACK, FRAME_SIZES.fit)}>
      <div className={cx(FRAME_BOX, "bg-line-soft")} />
      <p className={cx(FRAME_CAPTION, "invisible")}>Preview</p>
    </div>
  );
}

/** SegmentedControl's height while it loads: 40px segments inside a 1px border. */
function ControlPlaceholder() {
  return <div aria-hidden="true" className="h-10.5" />;
}

interface Parts {
  MotionPreview: typeof import("./MotionPreview").MotionPreview;
  SegmentedControl: typeof import("@/components/ui/SegmentedControl").SegmentedControl;
}

/** The parts once loaded, so a dialog mounted later has them from its first render. */
let loadedParts: Parts | null = null;
let loadingParts: Promise<Parts> | null = null;

/** Loads the preview and the control once for the page; a failed load is tried again. */
function loadParts(): Promise<Parts> {
  loadingParts ??= Promise.all([
    import("./MotionPreview"),
    import("@/components/ui/SegmentedControl"),
  ]).then(
    ([preview, control]) =>
      (loadedParts = {
        MotionPreview: preview.MotionPreview,
        SegmentedControl: control.SegmentedControl,
      }),
    (error: unknown) => {
      loadingParts = null;
      throw error;
    },
  );
  return loadingParts;
}

export interface MotionPreviewDialogProps {
  garment: Garment;
  /** The garment color, e.g. "#8E3328". */
  color: Hex;
  /** The text on the ad ("Monsoon"); the dialog is titled "Monsoon, as a motion ad". */
  title: string;
  /** The small line on the ad ("Aditi Rao, textile design"). */
  subtitle?: string;
  /** The move shown first. Default "orbit", as in the tool. */
  defaultMove?: CameraMove;
  /** The button that opens the dialog, such as "Turn in 3D". Rendered as the trigger. */
  children: ReactElement;
}

export function MotionPreviewDialog({
  garment,
  color,
  title,
  subtitle,
  defaultMove = "orbit",
  children,
}: MotionPreviewDialogProps) {
  const [move, setMove] = useState<CameraMove>(defaultMove);
  const [paused, setPaused] = useState(false);
  const [parts, setParts] = useState(() => loadedParts);
  const moveLabelId = useId();

  function load() {
    if (!parts) loadParts().then(setParts, () => {});
  }

  return (
    <Dialog.Root onOpenChange={(open) => open && load()}>
      <style href="notch-dialog-fade" precedence="default">
        {FADE_KEYFRAMES}
      </style>
      <Dialog.Trigger asChild onPointerEnter={load} onFocus={load}>
        {children}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={cx("fixed inset-0 z-50 bg-night/60", FADE)} />
        <Dialog.Content
          className={cx(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto overscroll-contain border border-line bg-card text-ink",
            FADE,
          )}
        >
          <div className="flex items-start gap-4 px-6 pt-6 pb-5">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Dialog.Title className="font-serif text-34">{title}, as a motion ad</Dialog.Title>
              <Dialog.Description className="text-14 text-ink-2">
                A preview. The Studio makes the real ad from the depth in a photo.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="quiet" size="sm" icon={X} aria-label="Close" className="shrink-0" />
            </Dialog.Close>
          </div>

          <div data-surface="dark" className="relative flex justify-center bg-night p-6">
            {parts ? (
              <>
                <parts.MotionPreview
                  garment={garment}
                  color={color}
                  title={title}
                  subtitle={subtitle}
                  move={move}
                  paused={paused}
                  size="fit"
                />
                {/* The wrapper places it; the button keeps touch-target's own positioning. */}
                <span className="absolute right-4 bottom-4 motion-reduce:hidden">
                  <Button
                    variant="onDarkOutline"
                    size="sm"
                    icon={paused ? Play : Pause}
                    aria-label={paused ? "Play preview" : "Pause preview"}
                    onClick={() => setPaused((on) => !on)}
                  />
                </span>
              </>
            ) : (
              <FramePlaceholder />
            )}
          </div>

          <div className="flex flex-col items-start gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <span id={moveLabelId} className="text-14 font-semibold">
              Camera move
            </span>
            {parts ? (
              <parts.SegmentedControl
                size="sm"
                options={CAMERA_MOVES}
                value={move}
                onValueChange={setMove}
                aria-label="Camera move"
                aria-labelledby={moveLabelId}
              />
            ) : (
              <ControlPlaceholder />
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
