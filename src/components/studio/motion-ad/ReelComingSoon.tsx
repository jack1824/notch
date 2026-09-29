import Link from "next/link";
import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { COMING_SOON } from "@/lib/studio-nav";

// "Reel from lookbook" in the motion ad tool (docs/SCREENS.md §9): the reel generator is not
// built yet, so the mode shows what it will do, in the same dotted work area as the Studio's
// other coming-soon pages (ComingSoon.tsx), and links to the tool's own page.

export interface ReelComingSoonProps {
  className?: string;
}

export function ReelComingSoon({ className }: ReelComingSoonProps) {
  const titleId = useId();
  const { title, description } = COMING_SOON.reels;

  return (
    <div className={cx("flex p-4 sm:p-5 lg:p-7", className)}>
      <section
        aria-labelledby={titleId}
        className="flex min-h-[360px] flex-1 items-center justify-center border border-line bg-canvas px-6 py-10 pattern-dots sm:p-8"
      >
        <div className="flex max-w-[480px] flex-col items-center gap-4 text-center">
          <p className="text-13 text-chalk">Coming soon</p>
          <h2 id={titleId} className="font-serif text-34">
            {title}
          </h2>
          <p className="text-18 leading-normal text-ink-2">{description}</p>
          <Button asChild variant="outline" size="md" className="mt-2">
            <Link href="/studio/tools/reels">Open the reel generator page</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
