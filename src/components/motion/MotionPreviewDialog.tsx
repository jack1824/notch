"use client";

import { useId, useState, type ReactElement } from "react";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/Button";
import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { cx } from "@/lib/cx";
import type { CameraMove, Hex } from "@/lib/types";
import { CAMERA_MOVES, MotionPreview } from "./MotionPreview";

// "Turn in 3D" on the homepage (docs/SCREENS.md §1): the garment as a motion ad, in a
// dialog, until the real 3D viewer exists. The stage and caption are the motion ad tool's
// (MotionAd.dc.html:41-57), the camera moves its settings (:62-67).
//
// Radix Dialog moves focus into the panel, traps it there and gives it back to the trigger
// on close; Escape and a click on the overlay close it. Open and close fade over 180ms on
// the Notch ease, and not at all with reduced motion. Radix keeps the panel mounted until
// a CSS animation ends, so the fade is a keyframe animation; the keyframes are hoisted into
// the document head once by React (the precedence prop), whichever dialog renders first.

const FADE_KEYFRAMES =
  "@keyframes notch-dialog-in{from{opacity:0}}@keyframes notch-dialog-out{to{opacity:0}}";

const FADE =
  "motion-safe:data-[state=open]:animate-[notch-dialog-in_180ms_var(--ease-notch)] motion-safe:data-[state=closed]:animate-[notch-dialog-out_180ms_var(--ease-notch)]";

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
  const moveLabelId = useId();

  return (
    <Dialog.Root>
      <style href="notch-dialog-fade" precedence="default">
        {FADE_KEYFRAMES}
      </style>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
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

          <div data-surface="dark" className="flex justify-center bg-night p-6">
            <MotionPreview
              garment={garment}
              color={color}
              title={title}
              subtitle={subtitle}
              move={move}
              size="fit"
            />
          </div>

          <div className="flex flex-col items-start gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <span id={moveLabelId} className="text-14 font-semibold">
              Camera move
            </span>
            <SegmentedControl
              size="sm"
              options={CAMERA_MOVES}
              value={move}
              onValueChange={setMove}
              aria-label="Camera move"
              aria-labelledby={moveLabelId}
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
