"use client";

import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { fileTypeName } from "@/lib/preflight";

// The file Print Studio checks: its thumbnail, its name, its type and pixel size in mono, and
// "Choose another file" (the student's pictures, or an upload). Before one is chosen it says
// so and offers the picker.

export interface PrintFileBlockProps {
  file: { label: string; src: string | null; fileType: string; width: number; height: number; repeatLabel: string | null } | null;
  /** "Opening", "Uploading" or a problem with the file, said under its name. */
  status: string | null;
  onChoose: () => void;
  disabled?: boolean;
  className?: string;
}

export function PrintFileBlock({ file, status, onChoose, disabled = false, className }: PrintFileBlockProps) {
  const statusId = useId();
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      <span className="text-14 font-semibold">Your file</span>
      {file ? (
        <div className="flex items-start gap-3">
          <span className="relative block size-16 shrink-0 overflow-hidden border border-line bg-paper-2">
            {file.src ? (
              // A stored file of the student's, or one chosen in this browser.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={file.src} alt="" className="absolute inset-0 size-full object-cover" />
            ) : null}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="line-clamp-2 text-13 font-semibold">{file.label}</span>
            <span className="font-mono text-11 text-ink-2">
              {fileTypeName(file.fileType)}, {file.width} x {file.height} px
            </span>
            {file.repeatLabel ? <span className="text-12 text-ink-2">Repeat Maker tile, {file.repeatLabel}</span> : null}
          </span>
        </div>
      ) : null}
      {status ? (
        <p id={statusId} aria-live="polite" className="text-13 text-ink-2">
          {status}
        </p>
      ) : null}
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={onChoose}
        aria-describedby={status ? statusId : undefined}
        className="self-start"
      >
        {file ? "Choose another file" : "Choose a file"}
      </Button>
    </div>
  );
}
