import Link from "next/link";
import { ROUTE_GROUPS } from "./routes";

/** Links to every route. Temporary scaffolding for M0–M3; not part of the design system. */
export function RouteIndex() {
  return (
    <nav aria-label="All pages" className="grid gap-10 sm:grid-cols-3 sm:gap-8">
      {ROUTE_GROUPS.map((group) => (
        <div key={group.title}>
          <h3 className="border-b border-ink pb-3 text-[15px] font-semibold">{group.title}</h3>
          <ul>
            {group.routes.map((route) => (
              <li key={route.href} className="border-b border-line">
                <Link
                  href={route.href}
                  className="flex min-h-11 items-center justify-between gap-4 py-2 text-[15px] text-ink transition-colors duration-(--duration-quick) ease-notch hover:text-indigo"
                >
                  <span>{route.label}</span>
                  <span className="text-[13px] text-chalk">{route.milestone}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
