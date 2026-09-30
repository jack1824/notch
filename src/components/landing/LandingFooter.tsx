import { ThemeToggle } from "./ThemeToggle";

// The landing page's footer (landing.html:245-252, :561-572): the row with the tagline, the
// section links and the theme switch (wrapping on phones), and under it the huge "Notch"
// with its notch mark, decorative and hidden from assistive technology.

const LINKS = [
  { href: "#loop", label: "How it works" },
  { href: "#branches", label: "Branches" },
  { href: "#assistant", label: "Assistant" },
  { href: "#print", label: "Printing" },
] as const;

export function LandingFooter() {
  return (
    <footer className="border-t border-line pt-[26px] pb-[30px]">
      <div className="mx-auto w-[min(1280px,100%)] px-[clamp(20px,4vw,56px)]">
        <div className="flex flex-wrap items-center justify-between gap-5 text-14 leading-[1.55] text-ink-2">
          <span>For fashion and textile design students</span>
          <nav aria-label="Footer" className="flex gap-[22px]">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} className="touch-target no-underline hover:text-ink">
                {link.label}
              </a>
            ))}
          </nav>
          <ThemeToggle />
        </div>
        <p
          aria-hidden="true"
          className="mt-[30px] flex items-start gap-[.04em] font-serif text-[clamp(120px,26vw,380px)] leading-[.78] font-normal tracking-[-.03em] text-ink"
        >
          <svg viewBox="0 0 18 18" className="mt-[.12em] size-[.16em] shrink-0">
            <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
          </svg>
          Notch
        </p>
      </div>
    </footer>
  );
}
