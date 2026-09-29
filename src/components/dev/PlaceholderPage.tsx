import Link from "next/link";
import { RouteIndex } from "./RouteIndex";

interface PlaceholderPageProps {
  /** The screen's name, shown as the page heading. */
  title: string;
  /** One sentence on what the screen will do, in plain words. */
  summary: string;
  /** Milestone that builds the real screen, e.g. "M3". */
  milestone: string;
  /** Mockup file in docs/mockups, when the screen has one. */
  mockup?: string;
}

/**
 * Stand-in for a screen that is not built yet, so every route resolves and links work.
 * Temporary scaffolding for M0; each one is replaced by the real screen.
 */
export function PlaceholderPage({ title, summary, milestone, mockup }: PlaceholderPageProps) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-4 sm:px-9">
          <Link
            href="/"
            aria-label="Notch home"
            className="-mx-2 flex min-h-11 items-center gap-2.5 px-2 text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
            </svg>
            <span className="font-serif text-[28px] leading-none">Notch</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pt-12 pb-20 sm:px-9 sm:pt-16">
        <div className="max-w-[640px]">
          <h1 className="font-serif text-[44px] leading-none">{title}</h1>
          <p className="mt-4 text-[17px] leading-[1.55] text-ink-2">{summary}</p>
          <p className="mt-3 text-[14px] leading-[1.5] text-chalk">
            Built in {milestone}
            {mockup ? `, from docs/mockups/${mockup}` : ""}.
          </p>
        </div>

        <div className="mt-16 border-t border-line pt-10">
          <RouteIndex headingLevel="h2" />
        </div>
      </main>
    </div>
  );
}
