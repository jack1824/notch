import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

// The page for a Studio page or tool that is not built yet (docs/SCREENS.md §3): the page
// title, then a dotted work area that says what it will do and, for a tool, when it arrives,
// and leads back. The copy lives with the nav (src/lib/studio-nav.ts), the tools' from the
// tool registry (src/lib/tools.ts).
//
// A Studio page (Someday, Calendar) takes the Studio page title (44) and leads back to Today.
// A tool takes the tool title (40), as the v2 tool mockups draw it. A project's tool (the
// Range Planner, the Fit Log) names its project over the title, as RangePlanner.dc.html's
// header does, and leads back to that project. From lg up the work area fills the viewport
// height; a Studio page's ends clear of the floating capture button, which tools do not have.
// The same panel, with its own `status` line and `action`, is a built tool's "No project in
// progress" state (the portfolio generator and the motion ad open a project in progress).
// A page that stays coming soon can point to what already works in its place (`meanwhile`,
// round 3, N1): a line under a hairline, with a quiet link to it.

export interface ComingSoonProps {
  /** The page name, the h1. */
  title: string;
  /** One or two plain sentences on what it will do. */
  description: string;
  /** When it arrives, in plain words. */
  arrives?: string;
  /** A tool's page: the tool title size, and no capture button to clear. */
  tool?: boolean;
  /** The project a project's tool belongs to: named over the title and linked back to. */
  project?: { title: string; href: string };
  /** The small line over the description, "Coming soon" by default. */
  status?: string;
  /** The way on, instead of back to the project or to Today. */
  action?: { label: string; href: string };
  /** What works now in its place: one sentence, and a link to it. */
  meanwhile?: { text: string; link?: { label: string; href: string } };
  className?: string;
}

export function ComingSoon({
  title,
  description,
  arrives,
  tool = false,
  project,
  status = "Coming soon",
  action,
  meanwhile,
  className,
}: ComingSoonProps) {
  return (
    <div
      className={cx(
        "flex flex-col gap-5.5 px-4 py-5 lg:min-h-dvh lg:px-9 lg:pt-7",
        tool ? "lg:pb-9" : "lg:pb-24",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {project ? (
          <Link
            href={project.href}
            className="self-start truncate text-13 text-ink-2 transition-colors hover:text-ink touch-target max-w-full"
          >
            {project.title}
          </Link>
        ) : null}
        <h1 className={cx("font-serif", tool ? "text-40" : "text-44")}>{title}</h1>
      </div>
      <div className="flex min-h-[360px] flex-1 items-center justify-center border border-line bg-canvas p-8 pattern-dots">
        <div className="flex max-w-[480px] flex-col items-center gap-4 text-center">
          <p className="text-13 text-chalk">{status}</p>
          <p className="text-18 leading-normal text-ink-2">{description}</p>
          {arrives ? <p className="text-14 text-ink-2">{arrives}</p> : null}
          <Button asChild variant="outline" size="md" className="mt-2">
            {action ? (
              <Link href={action.href}>{action.label}</Link>
            ) : project ? (
              <Link href={project.href}>Back to the project</Link>
            ) : (
              <Link href="/studio">Back to Today</Link>
            )}
          </Button>
          {meanwhile ? (
            <div className="mt-4 flex flex-col items-center gap-3 border-t border-line pt-5">
              <p className="text-14 text-ink-2">
                <span className="font-semibold text-ink">Meanwhile: </span>
                {meanwhile.text}
              </p>
              {meanwhile.link ? (
                <Button asChild variant="quiet" size="sm">
                  <Link href={meanwhile.link.href}>{meanwhile.link.label}</Link>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
