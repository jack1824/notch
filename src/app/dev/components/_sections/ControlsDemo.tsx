"use client";

import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Chip, Tag } from "@/components/ui/Chip";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

// Stateful demos for ControlsSection: chips that toggle and segmented controls that switch.

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-13 text-chalk">{label}</p>
      {children}
    </div>
  );
}

/** Each state once. The enabled chips toggle so hover, focus and pressed can be tried. */
export function ChipStatesDemo() {
  const [off, setOff] = useState(false);
  const [on, setOn] = useState(true);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-x-10 gap-y-6">
        <Example label="Starts off">
          <div>
            <Chip pressed={off} onPressedChange={setOff}>
              A-line
            </Chip>
          </div>
        </Example>
        <Example label="Starts on">
          <div>
            <Chip pressed={on} onPressedChange={setOn}>
              Hand-block print
            </Chip>
          </div>
        </Example>
        <Example label="Off, disabled">
          <div>
            <Chip pressed={false} disabled>
              Khadi
            </Chip>
          </div>
        </Example>
        <Example label="On, disabled">
          <div>
            <Chip pressed disabled>
              1970s
            </Chip>
          </div>
        </Example>
      </div>
      <p className="text-13 text-ink-2">
        In Windows high contrast, fills are removed. Every chip keeps its outline, and a
        pressed chip takes the system highlight color, so the on state still shows.
      </p>
    </div>
  );
}

// The tag filters in docs/mockups/Swatchbook.dc.html:50-54, 16px apart as in the mockup.
const SWATCHBOOK_FILTERS = ["Hand-block print", "A-line", "Khadi", "1970s", "Rain"];

/** The Swatchbook filter row: any number of chips can be on. */
export function ChipFilterDemo() {
  const [active, setActive] = useState<string[]>(["Hand-block print"]);

  function toggle(tag: string, pressed: boolean) {
    setActive((current) =>
      pressed ? [...current, tag] : current.filter((existing) => existing !== tag),
    );
  }

  return (
    <Example label="Swatchbook filter row. Tap to turn a filter on or off">
      <div role="group" aria-label="Filter by tag" className="flex flex-wrap items-center gap-4">
        {SWATCHBOOK_FILTERS.map((tag) => (
          <Chip
            key={tag}
            pressed={active.includes(tag)}
            onPressedChange={(pressed) => toggle(tag, pressed)}
          >
            {tag}
          </Chip>
        ))}
      </div>
      <p className="text-13 text-ink-2">
        {active.length === 0
          ? "No filters on"
          : `Filtering by ${SWATCHBOOK_FILTERS.filter((tag) => active.includes(tag)).join(", ")}`}
      </p>
    </Example>
  );
}

const VIEWS = [
  { value: "grid", label: "Grid" },
  { value: "table", label: "Cutting table" },
] as const;

const PERIODS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "season", label: "Season" },
] as const;

const MODES = [
  { value: "photo", label: "From one photo" },
  { value: "reel", label: "Reel from lookbook", disabled: true },
] as const;

/** Every size and state. Arrow keys move the selection; clicking the selected one keeps it. */
export function SegmentedControlDemo() {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("table");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["value"]>("30d");
  const [mode, setMode] = useState<(typeof MODES)[number]["value"]>("photo");

  const periodLabel = PERIODS.find((option) => option.value === period)?.label;

  return (
    <div className="flex flex-wrap gap-x-12 gap-y-8">
      <Example label="Default size, two segments">
        <div>
          <SegmentedControl aria-label="View" options={VIEWS} value={view} onValueChange={setView} />
        </div>
        <p className="text-13 text-ink-2">
          {view === "grid" ? "Showing the grid" : "Showing the cutting table"}
        </p>
      </Example>
      <Example label="Small size, three segments">
        <div>
          <SegmentedControl
            aria-label="Period"
            size="sm"
            options={PERIODS}
            value={period}
            onValueChange={setPeriod}
          />
        </div>
        <p className="text-13 text-ink-2">Showing the last {periodLabel?.toLowerCase()}</p>
      </Example>
      <Example label="One segment disabled">
        <div>
          <SegmentedControl aria-label="Mode" options={MODES} value={mode} onValueChange={setMode} />
        </div>
      </Example>
      <Example label="Whole control disabled">
        <div>
          <SegmentedControl
            aria-label="View, disabled"
            options={VIEWS}
            value="grid"
            onValueChange={() => {}}
            disabled
          />
        </div>
      </Example>
    </div>
  );
}

/** Portfolio dark mode (data-theme="dark"): the tokens flip and every pairing still reads. */
export function DarkThemeDemo() {
  const [print, setPrint] = useState(true);
  const [aLine, setALine] = useState(false);
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("grid");

  return (
    <div data-theme="dark" className="flex flex-col gap-6 bg-paper p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <Chip pressed={print} onPressedChange={setPrint}>
          Hand-block print
        </Chip>
        <Chip pressed={aLine} onPressedChange={setALine}>
          A-line
        </Chip>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Tag>Texture</Tag>
        <Tag>Weathered</Tag>
        <Tag variant="outline">CLO3D</Tag>
        <Badge className="ml-2">Recruiter</Badge>
      </div>
      <div>
        <SegmentedControl
          aria-label="View in dark mode"
          options={VIEWS}
          value={view}
          onValueChange={setView}
        />
      </div>
    </div>
  );
}
