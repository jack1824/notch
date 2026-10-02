import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export interface ShareSheetProps {
  /** The heading, serif 30 beside the notch mark (MobileCapture.dc.html:26-29). */
  title: ReactNode;
  /** A line under the heading: what has happened to the share already. */
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * The share page's frame (docs/SCREENS.md §11, MobileCapture.dc.html:19-49): what opens when
 * a student shares to Notch. A page, not a dialog: there is nothing behind it to close back
 * to, so the other app's post the mockup dims is not drawn, only the night it sits on. On
 * phones the sheet is docked at the bottom (paper, 20px top corners, the 40 x 4 handle,
 * padding 12 20 28), and slides up as it opens; from md it is a 440px square panel with a
 * line border in the middle of the night, as the Studio's sheets are. Outside the Studio
 * shell, so the mark is indigo, not the project accent.
 */
export function ShareSheet({ title, description, children, className }: ShareSheetProps) {
  return (
    <main
      data-surface="dark"
      className="flex min-h-dvh flex-col justify-end bg-night md:items-center md:justify-center md:px-8 md:py-16"
    >
      <div
        data-surface="light"
        className={cx(
          "flex w-full flex-col gap-4 bg-paper text-ink",
          "rounded-t-sheet px-5 pt-3 pb-[max(28px,env(safe-area-inset-bottom))] max-md:animate-sheet-up",
          "md:max-w-[440px] md:animate-rise-in md:rounded-none md:border md:border-line md:p-6",
          className,
        )}
      >
        <span aria-hidden="true" className="h-1 w-10 shrink-0 self-center rounded-full bg-line md:hidden" />
        <div className="flex flex-col gap-1.5">
          <h1 className="flex items-center gap-2.5 font-serif text-30 leading-none">
            <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0 fill-indigo">
              <path d="M1 2 L17 2 L9 16 Z" />
            </svg>
            {title}
          </h1>
          {description ? <p className="text-14 text-ink-2">{description}</p> : null}
        </div>
        {children}
      </div>
    </main>
  );
}
