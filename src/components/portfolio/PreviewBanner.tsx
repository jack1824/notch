import Link from "next/link";
import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";

export interface PreviewBannerProps extends Omit<ComponentProps<"div">, "children"> {
  /** Whether the project is live: the banner then links to the public page. */
  published: boolean;
  /** The project on the Workbench. */
  workbenchHref: string;
  /** The public page, when published. */
  liveHref: string | null;
}

// Text links on night: 44px tall for touch, underlined so they read as links in 14px text.
const link =
  "inline-flex min-h-11 items-center font-semibold underline decoration-1 underline-offset-4 transition-colors hover:text-indigo";

/**
 * The slim bar over the owner's preview of a project page (docs/plans/round3/m6.md, B3): what
 * the page is, and the way back. Night, with data-surface="dark" so its text and focus ring
 * keep their contrast on any template. Not sticky, so the chapter nav keeps the top of the
 * window; hidden in print.
 */
export function PreviewBanner({ published, workbenchHref, liveHref, className, ...props }: PreviewBannerProps) {
  return (
    <div
      {...props}
      data-surface="dark"
      role="region"
      aria-label="Preview"
      className={cx("bg-night text-14 text-ink print:hidden", className)}
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-0 px-5 py-1.5 md:px-20">
        <p className="py-2.5 sm:flex-1">
          {published ? "Preview of your published page." : "Preview of your portfolio page. It is not published yet."}
        </p>
        <div className="flex flex-wrap items-center gap-x-6">
          <Link href={workbenchHref} className={link}>
            Back to the Workbench
          </Link>
          {liveHref && (
            <Link href={liveHref} className={link}>
              View the live page
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
