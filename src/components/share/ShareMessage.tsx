import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

export interface ShareMessageProps {
  /** What happened, or what the page is for: one or two plain sentences. */
  children: ReactNode;
  className?: string;
}

/**
 * The share page when there is nothing to file: the page opened on its own, a share that
 * saved nothing (its reason from SHARE_ERROR_TEXT), or a share that is not the student's.
 * The sentence, then the way into the Swatchbook. Going back to the other app is Android's
 * back gesture, as from any page.
 */
export function ShareMessage({ children, className }: ShareMessageProps) {
  return (
    <div className={cx("flex flex-col gap-4", className)}>
      <p className="text-15 leading-[1.55] text-ink-2">{children}</p>
      <Button asChild variant="outline" size="xl" className="w-full">
        <Link href="/studio/swatchbook">Open Swatchbook</Link>
      </Button>
    </div>
  );
}
