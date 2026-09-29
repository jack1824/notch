import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { DarkPanel } from "@/components/ui/DarkPanel";
import { Panel } from "@/components/ui/Panel";
import { savedFromCaption } from "@/lib/captions";
import { cx } from "@/lib/cx";
import { STAGE_COUNT, STAGES } from "@/lib/constants";
import { aditi, COLORS, items, projectItems, projects, projectStages } from "@/lib/mock";
import { currentStage } from "@/lib/progress";

// Panel, DarkPanel and Avatar on /dev/components, with content from the Today and Front Row
// mockups (Studio.dc.html:34-72 and 76-110, FrontRow.dc.html:33-80, StudioNav.dc.html:28-31)
// and the Workbench side panels (Workbench.dc.html:82-98).

const aditiProjects = projects
  .filter((project) => project.owner_id === aditi.id)
  .sort((a, b) => a.sort_order - b.sort_order)
  .map((project) => {
    const current = currentStage(projectStages.filter((stage) => stage.project_id === project.id));
    const label = STAGES.find((stage) => stage.key === current?.stage)?.label;
    const references = new Set(
      projectItems
        .filter((link) => link.project_id === project.id && link.stage === null)
        .map((link) => link.item_id),
    ).size;
    return {
      id: project.id,
      title: project.title,
      color: project.color,
      references,
      stage:
        current && label
          ? `Stage ${current.position} of ${STAGE_COUNT}, ${label.toLowerCase()}`
          : "All stages done",
    };
  });

const referenceTotal = aditiProjects.reduce((sum, project) => sum + project.references, 0);

const justSaved = [...items]
  .filter((item) => item.palette.length > 0)
  .sort((a, b) => b.created_at.localeCompare(a.created_at))
  .slice(0, 6);

// Each padding with the title size and gap it has in the mockups: the Workbench side panels
// (Workbench.dc.html:83, :89, :94), Front Row (FrontRow.dc.html:51) and Today (Studio.dc.html:36).
const PADDINGS = [
  { padding: 18, titleSize: 16, gap: 10, use: "Workbench side panels" },
  { padding: 20, titleSize: 17, gap: 12, use: "Front Row" },
  { padding: 22, titleSize: 18, gap: 16, use: "Today and the Workbench" },
] as const;

// "Coming up" on Today (Studio.dc.html:107-110). There is no calendar mock data yet, so the
// rows are copied here. An industry date that is not confirmed shows as "[date]" in chalk
// (CalendarEntry.date in src/lib/types.ts); a confirmed one is indigo.
const COMING_UP = [
  { date: "Oct 14", title: "Jury, graduation collection" },
  { date: "Oct 20", title: "Tech pack submission, look 3" },
  { date: null, title: "Lakmé Fashion Week" },
  { date: null, title: "Sustainable design competition closes" },
] as const;

// textOn() gives white on Madder red (7.9:1), night on Raw khadi (13:1) and black on Faded
// denim (5.2:1), where white (4.0:1) and night (4.4:1) both fall short.
const AVATARS = [
  { size: 36, color: COLORS.madderRed, initials: "white" },
  { size: 32, color: COLORS.madderRed, initials: "white" },
  { size: 36, color: COLORS.rawKhadi, initials: "night" },
  { size: 32, color: COLORS.rawKhadi, initials: "night" },
  { size: 36, color: COLORS.fadedDenim, initials: "black" },
] as const;

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-15 font-semibold">{title}</h3>
      {children}
      {note ? <p className="max-w-[640px] text-13 text-chalk">{note}</p> : null}
    </div>
  );
}

export function PanelsSection() {
  return (
    <section aria-labelledby="panels-section-title" className="flex flex-col gap-12">
      <h2 id="panels-section-title" className="font-serif text-34">
        Panels and avatars
      </h2>

      <Group
        title="Panel and dark panel, as on Today"
        note="Panel: card fill, 1px line border, padding 22, title 18, an indigo link on the title's baseline. Dark panel: night fill, gap 14, a pale indigo link that underlines on hover, a light onDark button and a footer under a dark divider."
      >
        <div className="flex flex-col gap-5.5 lg:flex-row">
          <Panel
            className="min-w-0 lg:flex-[1.45]"
            headingLevel="h4"
            title="On the workbench"
            action={{ label: "Open Workbench", href: "/studio/workbench" }}
          >
            <ul>
              {aditiProjects.map((project) => (
                <li
                  key={project.id}
                  className="flex items-center gap-3.5 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0"
                >
                  <span
                    aria-hidden="true"
                    className="size-10 shrink-0"
                    style={{ backgroundColor: project.color }}
                  />
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <span className="text-16 font-semibold">{project.title}</span>
                    <span className="text-13 text-ink-2">{project.stage}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <DarkPanel
            className="min-w-0 lg:flex-1"
            headingLevel="h4"
            title="Front Row"
            action={{ label: "See analytics", href: "/studio/front-row" }}
            footer={
              <div className="flex flex-col gap-2">
                <p className="text-14 text-ink-2">This week</p>
                <ul className="flex flex-col gap-2 text-15">
                  <li>A design lead at a D2C label in Bengaluru viewed your portfolio</li>
                  <li>Your 3D ad was saved 18 times on Instagram</li>
                </ul>
              </div>
            }
          >
            <p className="font-serif text-30">
              Your Monsoon collection gets three times more attention than your other work. Put
              it first.
            </p>
            <Button variant="onDark" className="self-start">
              Move it to the top
            </Button>
          </DarkPanel>
        </div>
      </Group>

      <Group
        title="Footer under a divider"
        note="The footer sits at the bottom of the panel with a 1px line above it. Gap 14, as on Today."
      >
        <Panel
          headingLevel="h4"
          title="Just saved to your Swatchbook"
          action={{ label: "Open Swatchbook", href: "/studio/swatchbook" }}
          gap={14}
          footer={
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="flex flex-1 flex-col gap-1.5">
                <h5 className="text-16 font-semibold">Someday</h5>
                <p className="text-14 text-ink-2">
                  Voice note, 0:42. A collection around Madras checks, but oversized
                </p>
                <p className="text-14 text-ink-2">Sketchbook page, scanned yesterday</p>
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <h5 className="text-16 font-semibold">Opportunities for you</h5>
                <p className="text-14 text-ink-2">
                  Print design internship at a D2C label, Bengaluru
                </p>
                <p className="text-14 text-ink-2">Paid brief: 3 block prints for a kidswear brand</p>
              </div>
            </div>
          }
        >
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {justSaved.map((item) => (
              <li key={item.id} className="flex flex-col gap-1.5">
                <span
                  aria-hidden="true"
                  className="block h-20 sm:h-[120px]"
                  style={{ backgroundColor: item.palette[0].hex }}
                />
                <span className="text-12 text-ink-2">{savedFromCaption(item)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </Group>

      <Group
        title="Front Row size, with a count on the right"
        note="Padding 20, title 17, gap 12. Any node can sit on the right; counts are mono."
      >
        <Panel
          className="max-w-[560px]"
          headingLevel="h4"
          title="References"
          titleSize={17}
          padding={20}
          gap={12}
          action={<span className="font-mono text-12 text-ink-2">{referenceTotal} references</span>}
        >
          <ul>
            {aditiProjects.map((project) => (
              <li
                key={project.id}
                className="flex justify-between gap-4 border-t border-line py-2.5 text-14 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span>{project.title}</span>
                <span className="font-mono">{project.references}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </Group>

      <Group
        title="Without a header"
        note="Front Row insight cards: padding 20, gap 12, rendered as a div. Only one dark panel belongs on a screen."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <DarkPanel as="div" padding={20} gap={12}>
            <p className="font-serif text-25">
              Monsoon gets three times more attention than your other work. Put it first.
            </p>
            <Button variant="onDark" size="sm" className="self-start">
              Reorder portfolio
            </Button>
          </DarkPanel>
          <Panel as="div" padding={20} gap={12}>
            <p className="font-serif text-25">Recruiters spend the longest on your tech pack pages.</p>
            <p className="text-14 text-ink-2">Add tech packs to your other two projects.</p>
          </Panel>
        </div>
      </Group>

      <Group
        title="Header spacing"
        note="Coming up has 4px between rows but 10px under its header, so it passes gap 4 and headerClassName pb-2.5."
      >
        <Panel
          className="max-w-[560px]"
          headingLevel="h4"
          title="Coming up"
          action={{ label: "Calendar", href: "/studio" }}
          gap={4}
          headerClassName="pb-2.5"
        >
          <ul className="flex flex-col gap-1">
            {COMING_UP.map((entry) => (
              <li key={entry.title} className="flex gap-4 border-t border-line py-3">
                <span
                  className={cx("w-16 shrink-0 font-mono text-13", entry.date ? "text-indigo" : "text-chalk")}
                >
                  {entry.date ?? "[date]"}
                </span>
                <span className="text-15">{entry.title}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </Group>

      <Group
        title="Padding"
        note="The shaded block is the content; the card band around it is the padding. Each panel has the title size it has in the mockups."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {PADDINGS.map(({ padding, titleSize, gap, use }) => (
            <Panel
              key={padding}
              headingLevel="h4"
              title={`Padding ${padding}, title ${titleSize}`}
              titleSize={titleSize}
              padding={padding}
              gap={gap}
            >
              <p className="bg-paper-2 px-3 py-4 text-14 text-ink-2">
                {use}, with a {gap}px gap
              </p>
            </Panel>
          ))}
        </div>
      </Group>

      <Group
        title="Avatar"
        note="Initials take textOn(): white, night or black, the first that reaches 4.5:1 on the fill. Next to the visible name the avatar is hidden from screen readers; on its own it is an image named after the person."
      >
        <ul className="flex flex-wrap gap-x-10 gap-y-6">
          {AVATARS.map(({ size, color, initials }) => (
            <li key={`${size}-${color.name}`} className="flex flex-col items-start gap-2">
              <Avatar name={aditi.full_name} color={color.hex} size={size} />
              <span className="text-13 text-chalk">
                Size {size} on {color.name}, {initials} initials
              </span>
            </li>
          ))}
        </ul>
        <div className="flex max-w-[248px] items-center gap-2.5 border-t border-line bg-paper-2 px-2 py-3">
          <Avatar name={aditi.full_name} color={COLORS.madderRed.hex} decorative />
          <span className="flex flex-col">
            <span className="text-14 font-semibold">{aditi.full_name}</span>
            <Link
              href={`/${aditi.username}`}
              className="touch-target self-start text-13 text-ink-2 transition-colors hover:text-ink"
            >
              View portfolio
            </Link>
          </span>
        </div>
      </Group>
    </section>
  );
}
