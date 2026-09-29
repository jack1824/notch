import Link from "next/link";

// Shown for unknown addresses and for notFound() in any route: a mistyped username, a
// project that is not published, a bad project id. Replaces Next's default page, which
// follows the OS dark mode and ignores the design system.

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-center px-5 py-16 sm:px-16">
      <Link
        href="/"
        aria-label="Notch home"
        className="-mx-2 flex min-h-11 items-center gap-2.5 self-start px-2 text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
        </svg>
        <span className="font-serif text-[28px] leading-none">Notch</span>
      </Link>
      <h1 className="mt-10 font-serif text-[56px] leading-[0.95] sm:text-[88px]">
        This page is not here
      </h1>
      <p className="mt-5 max-w-[520px] text-[17px] leading-[1.55] text-ink-2">
        The address may be mistyped, or the portfolio or project has not been published.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex h-12 items-center self-start rounded-full bg-indigo px-6 text-[15px] font-semibold whitespace-nowrap text-on-indigo transition-colors hover:bg-indigo-hover"
      >
        Go to the homepage
      </Link>
    </main>
  );
}
