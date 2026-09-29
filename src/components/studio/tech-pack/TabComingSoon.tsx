import { cx } from "@/lib/cx";

// A tech pack section that is not built yet (Construction, Print placement, Colorways;
// docs/SCREENS.md §10): the dotted board of the flats canvas with one plain sentence on what
// the section will hold, in the voice of the Studio's coming-soon pages.

export interface TabComingSoonProps {
  description: string;
  className?: string;
}

export function TabComingSoon({ description, className }: TabComingSoonProps) {
  return (
    <div
      className={cx(
        "flex min-h-[360px] flex-1 items-center justify-center border border-line bg-board p-8 pattern-dots",
        className,
      )}
    >
      <div className="flex max-w-[480px] flex-col items-center gap-3 text-center">
        <p className="text-13 text-chalk">Coming soon</p>
        <p className="text-18 leading-normal text-ink-2">{description}</p>
      </div>
    </div>
  );
}
