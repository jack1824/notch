import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CommandBar } from "@/components/studio/CommandBar";
import { ComingUp } from "@/components/studio/today/ComingUp";
import { FrontRowCard } from "@/components/studio/today/FrontRowCard";
import { JustSaved } from "@/components/studio/today/JustSaved";
import { TodayEmpty } from "@/components/studio/today/TodayEmpty";
import { TodayProjects } from "@/components/studio/today/TodayProjects";
import { Panel } from "@/components/ui/Panel";
import { getToday } from "@/lib/data/studio";
import { greetingFor } from "@/lib/dates";

// Today (docs/SCREENS.md §4, Studio.dc.html:23-113): the projects on the workbench, one
// insight from Front Row, the latest saves and what is coming up. ?empty=1 shows the
// new-student state.
//
// The Studio title template in studio/layout.tsx only reaches child segments (it does not
// apply to a page in the layout's own segment), so this page spells out its full title.
export const metadata: Metadata = { title: { absolute: "Today | Notch Studio" } };

export default async function TodayPage({ searchParams }: PageProps<"/studio">) {
  // The greeting depends on the time of the request, so this page is never prerendered.
  await connection();
  const [{ empty }, today] = await Promise.all([searchParams, getToday()]);
  const greeting = greetingFor(new Date());

  return (
    <div className="flex flex-col gap-5.5 px-4 py-5 md:px-9 md:py-7 lg:min-h-dvh">
      <div className="flex items-center gap-5">
        <h1 className="min-w-0 flex-1 font-serif text-34 leading-none md:text-44">
          {greeting}, {today.user.firstName}
        </h1>
        {/* Phones and tablets search from the top bar. From xl the bar is the mockup's
            450px (a 420px content box plus its padding and border), so the whole
            placeholder shows; between 1024 and 1279 it is narrower and cuts off. */}
        <div className="hidden shrink-0 lg:block lg:w-[300px] xl:w-[450px]">
          <CommandBar className="w-full" />
        </div>
      </div>

      {empty === "1" ? (
        <TodayEmpty />
      ) : (
        <>
          <div className="flex flex-col gap-5.5 lg:flex-row">
            <Panel
              title="On the workbench"
              action={{ label: "Open Workbench", href: "/studio/workbench" }}
              padding={22}
              gap={16}
              className="min-w-0 lg:flex-[1.45]"
            >
              <TodayProjects projects={today.projects} />
            </Panel>
            <FrontRowCard frontRow={today.frontRow} className="lg:flex-1" />
          </div>

          <div className="flex flex-col gap-5.5 lg:flex-1 lg:flex-row">
            <Panel
              title="Just saved to your Swatchbook"
              action={{ label: "Open Swatchbook", href: "/studio/swatchbook" }}
              padding={22}
              gap={14}
              className="min-w-0 lg:flex-[1.45]"
              footer={
                <div className="flex flex-col gap-4 sm:flex-row">
                  <MiniList
                    title="Someday"
                    lines={today.someday}
                    empty="Ideas you save for later show here."
                    link={{ label: "Open Someday", href: "/studio/someday" }}
                  />
                  {/* No source of opportunities yet: say so, and point to what works now. */}
                  <MiniList
                    title="Opportunities for you"
                    lines={today.opportunities}
                    empty="Nothing here yet. Front Row shows who looks at your portfolio."
                    link={today.opportunities.length > 0 ? undefined : { label: "Open Front Row", href: "/studio/front-row" }}
                  />
                </div>
              }
            >
              <JustSaved tiles={today.justSaved} />
            </Panel>
            <Panel
              title="Coming up"
              action={{ label: "Calendar", href: "/studio/calendar" }}
              padding={22}
              gap={4}
              headerClassName="pb-2.5"
              className="min-w-0 lg:flex-1"
            >
              {/* Clear of the floating capture button at the bottom right (lg and up). */}
              <ComingUp entries={today.comingUp} className="lg:pb-12" />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Someday and Opportunities under the saves (Studio.dc.html:90-100). An empty list says in
 * one line what will show up there, so its heading never stands alone; `link` opens the page
 * the list comes from (or, for Opportunities, what works in its place).
 */
function MiniList({
  title,
  lines,
  empty,
  link,
}: {
  title: string;
  lines: string[];
  empty: string;
  link?: { label: string; href: string };
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <h3 className="text-16 leading-[1.3] font-semibold">{title}</h3>
      {lines.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {lines.map((line, index) => (
            // Two saves can share a label ("Picture, Oct 3"): the place keeps keys unique.
            <li key={`${index}-${line}`} className="text-14 text-ink-2">
              {line}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-14 text-ink-2">{empty}</p>
      )}
      {link ? (
        <Link
          href={link.href}
          className="touch-target self-start text-14 font-semibold text-accent transition-colors hover:text-accent-hover"
        >
          {link.label}
        </Link>
      ) : null}
    </div>
  );
}
