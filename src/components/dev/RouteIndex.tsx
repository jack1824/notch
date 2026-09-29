import Link from "next/link";
import { ROUTE_GROUPS } from "./routes";

interface RouteIndexProps {
  /** Heading level for the group titles, so the page outline has no gaps. */
  headingLevel: "h2" | "h3";
}

/** Links to every route. Temporary scaffolding for M0–M3; not part of the design system. */
export function RouteIndex({ headingLevel: Heading }: RouteIndexProps) {
  return (
    <nav aria-label="All pages" className="grid gap-10 sm:grid-cols-3 sm:gap-8">
      {ROUTE_GROUPS.map((group) => (
        <div key={group.title}>
          <Heading className="border-b border-ink pb-3 text-[15px] font-semibold">
            {group.title}
          </Heading>
          <ul>
            {group.routes.map((route) => (
              <li key={route.href} className="border-b border-line">
                <Link
                  href={route.href}
                  className="flex min-h-11 items-center justify-between gap-4 py-2 text-[15px] text-ink transition-colors hover:text-indigo"
                >
                  <span>{route.label}</span>
                  <span className="shrink-0 text-[13px] text-chalk">{route.milestone}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
