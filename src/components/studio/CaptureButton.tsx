"use client";

import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cx } from "@/lib/cx";
import { isToolPage } from "@/lib/studio-nav";
import { useCapture } from "./StudioUI";

// The floating capture button (Studio.dc.html:115-118, docs/SCREENS.md §3): a 56px pill in
// the Studio accent, so it takes the active project's color. Bottom right on every Studio
// page (right 36, bottom 28); below lg it sits 16px above the tab bar. It opens the capture
// sheet. Left out of the tool pages (every /studio/tools/* page, the Sample Log, Craft
// studies, Print Studio and a project's tools at /studio/workbench/<id>/<tool>; isToolPage),
// which are focused workspaces with their own controls in that corner; the command menu's
// "Capture a reference" still works there.

export interface CaptureButtonProps {
  className?: string;
}

export function CaptureButton({ className }: CaptureButtonProps) {
  const capture = useCapture();
  const pathname = usePathname();
  if (isToolPage(pathname)) return null;

  return (
    <button
      type="button"
      onClick={capture.open}
      aria-haspopup="dialog"
      className={cx(
        "fixed right-4 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 inline-flex h-14 cursor-pointer items-center gap-2.5 rounded-full bg-accent px-6 text-15 font-semibold whitespace-nowrap text-on-accent shadow-capture transition-colors hover:bg-accent-hover motion-safe:active:translate-y-px lg:right-9 lg:bottom-7",
        className,
      )}
    >
      <Plus size={18} strokeWidth={1.75} aria-hidden />
      Capture
    </button>
  );
}
