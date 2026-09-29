import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

// The page for a Studio item that is not built yet (docs/SCREENS.md §3: Someday, Calendar,
// Opportunities, Material library, Collaborators, Reel generator): the page title, then a
// dotted work area that says what the page will do and leads back to Today. The copy lives
// with the nav items (COMING_SOON in src/lib/studio-nav.ts). From lg up the work area fills
// the viewport height, ending clear of the floating capture button.

export interface ComingSoonProps {
  /** The page name, the h1. */
  title: string;
  /** One or two plain sentences on what it will do. */
  description: string;
  className?: string;
}

export function ComingSoon({ title, description, className }: ComingSoonProps) {
  return (
    <div className={cx("flex flex-col gap-5.5 px-4 py-5 lg:min-h-dvh lg:px-9 lg:pt-7 lg:pb-24", className)}>
      <h1 className="font-serif text-44">{title}</h1>
      <div className="flex min-h-[360px] flex-1 items-center justify-center border border-line bg-canvas p-8 pattern-dots">
        <div className="flex max-w-[480px] flex-col items-center gap-4 text-center">
          <p className="text-13 text-chalk">Coming soon</p>
          <p className="text-18 leading-normal text-ink-2">{description}</p>
          <Button asChild variant="outline" size="md" className="mt-2">
            <Link href="/studio">Back to Today</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
