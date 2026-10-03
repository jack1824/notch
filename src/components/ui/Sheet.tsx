"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { cx } from "@/lib/cx";

// A modal panel that is a bottom sheet on phones and a centered panel from md up. The sheet
// look is the share sheet's (MobileCapture.dc.html:24-25): paper, 20px top corners, a 40 x 4
// grab handle, padding 12 20 28. The desktop panel is square with a 1px line border, as panels
// are. Used by the capture sheet, the phone "More" menu, "New project" and other small
// Studio dialogs.
//
// Radix Dialog: focus moves in and is trapped, Escape and a click outside close it, focus
// returns to the trigger, and the page behind is inert. A sheet opened without a trigger (from
// a selection, a menu command, a query parameter) returns focus to whatever had it when it
// opened. The title and description are real Dialog.Title and Dialog.Description.
//
// Sheets stack: one opened over another (a confirm over a form, a picker over an editor) sits
// a layer higher, so its overlay dims the sheet below as well as the page. Each open sheet
// takes the next layer when its content mounts and gives it back when it closes.

export interface SheetProps {
  /** Controlled open state. Leave out with `trigger` for an uncontrolled sheet. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The element that opens it, rendered as the Dialog trigger (asChild). */
  trigger?: ReactElement;
  /** The heading, serif 30 (MobileCapture.dc.html:28). */
  title: ReactNode;
  /** Something before the title on the same line, such as the notch mark. */
  titleLead?: ReactNode;
  /** A line under the title. Shown; also the dialog's description. */
  description?: ReactNode;
  /** Hide the heading visually but keep it for screen readers (a menu that needs no title). */
  hideTitle?: boolean;
  /** Width from md up: sm 440, md 560. Default sm. */
  size?: "sm" | "md";
  /**
   * Called on Escape before the sheet closes. Radix listens for Escape on the document in
   * the capture phase, so a field inside cannot stop it: call `event.preventDefault()` here
   * to keep the sheet open (an edit in progress cancels instead).
   */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  children: ReactNode;
  className?: string;
}

const WIDTH = { sm: "md:max-w-[440px]", md: "md:max-w-[560px]" } as const;

/** The layers taken by open sheets, bottom first. */
const layers: symbol[] = [];

/** The overlay and content z-index of a layer: 40 and 50 at the bottom (z-40, z-50), 10 more per sheet above. */
function layerStyle(layer: number, part: "overlay" | "content") {
  return layer === 0 ? undefined : { zIndex: (part === "overlay" ? 40 : 50) + layer * 10 };
}

/** Takes a layer while mounted (inside Dialog.Content, so while the sheet is open) and reports it. */
function SheetLayer({ onLayer }: { onLayer: (layer: number) => void }) {
  useLayoutEffect(() => {
    const token = Symbol("sheet");
    layers.push(token);
    onLayer(layers.length - 1);
    return () => {
      const at = layers.indexOf(token);
      if (at >= 0) layers.splice(at, 1);
    };
  }, [onLayer]);
  return null;
}

export function Sheet({
  open,
  onOpenChange,
  trigger,
  title,
  titleLead,
  description,
  hideTitle = false,
  size = "sm",
  onEscapeKeyDown,
  children,
  className,
}: SheetProps) {
  // What had focus when the sheet opened, for sheets without a trigger to return to.
  const returnTo = useRef<HTMLElement | null>(null);
  const [layer, setLayer] = useState(0);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : null}
      <Dialog.Portal>
        <Dialog.Overlay
          style={layerStyle(layer, "overlay")}
          className="fixed inset-0 z-40 bg-night/60 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out"
        />
        <Dialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          onEscapeKeyDown={onEscapeKeyDown}
          style={layerStyle(layer, "content")}
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            // With a trigger, Radix returns focus to it. Without one it would fall to the page.
            if (trigger || !returnTo.current?.isConnected) return;
            event.preventDefault();
            // Skip focus if the target is behind a closing Sheet's aria-hidden layer; the
            // caller's focusWhenShown() waits for aria-hidden to clear and handles it then.
            if (!returnTo.current.closest("[aria-hidden='true']")) {
              returnTo.current.focus();
            }
          }}
          className={cx(
            // The panel scrolls and the column inside it never shrinks: were the panel the flex
            // column, its max height would squash fixed-height children (a 48px "Done" to its
            // 24px line of text) once the content overflows.
            "fixed z-50 overflow-y-auto overscroll-contain bg-paper text-ink outline-none",
            // Phones: a sheet from the bottom edge.
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-sheet px-5 pt-3 pb-[max(28px,env(safe-area-inset-bottom))]",
            "max-md:data-[state=open]:animate-sheet-up max-md:data-[state=closed]:animate-sheet-down",
            // md and up: a centered square panel.
            "md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:max-h-[88dvh] md:w-[calc(100vw-64px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-none md:border md:border-line md:p-6",
            "md:data-[state=open]:animate-rise-in md:data-[state=closed]:animate-fade-out",
            WIDTH[size],
            className,
          )}
        >
          <SheetLayer onLayer={setLayer} />
          <div className="flex flex-col gap-4">
            <span aria-hidden="true" className="h-1 w-10 shrink-0 self-center rounded-full bg-line md:hidden" />
            <div className={cx("flex items-start gap-3", hideTitle && "justify-end")}>
              <div className={cx("flex min-w-0 flex-1 flex-col gap-1.5", hideTitle && "sr-only")}>
                <Dialog.Title className="flex items-center gap-2.5 font-serif text-30 leading-none">
                  {titleLead}
                  {title}
                </Dialog.Title>
                {description ? (
                  <Dialog.Description className="text-14 text-ink-2">{description}</Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close
                aria-label="Close"
                className="-mt-1 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
              >
                <X size={18} strokeWidth={1.75} aria-hidden />
              </Dialog.Close>
            </div>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Closes the sheet it is in when clicked: wrap a link or button with it (asChild). */
export const SheetClose = Dialog.Close;
