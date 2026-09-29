import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { Tag } from "@/components/ui/Chip";
import {
  ChipFilterDemo,
  ChipStatesDemo,
  DarkThemeDemo,
  SegmentedControlDemo,
} from "./ControlsDemo";

// Chip, Tag, Badge and SegmentedControl on /dev/components. Copy comes from the mockups:
// Swatchbook.dc.html (filters, "Tagged automatically"), MobileCapture.dc.html ("Tagged for
// you"), Main.dc.html:235-236 (the words on the outline tags; those 32px pills themselves
// are built with the brand band in M2), FrontRow.dc.html (badges, period control).

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <h3 className="text-15 font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-13 text-chalk">{label}</p>
      {children}
    </div>
  );
}

export function ControlsSection() {
  return (
    <section aria-labelledby="controls-title" className="flex flex-col gap-10">
      <h2 id="controls-title" className="font-serif text-34">
        Chips, tags, badges and segmented controls
      </h2>

      <Group title="Chip">
        <ChipStatesDemo />
        <ChipFilterDemo />
      </Group>

      <Group title="Tag">
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <Example label="Fill, tagged automatically">
            <div className="flex flex-wrap gap-1.5">
              <Tag>Texture</Tag>
              <Tag>Weathered</Tag>
              <Tag>Earth tones</Tag>
              <Tag>Architecture</Tag>
            </div>
          </Example>
          <Example label="Fill, tagged for you">
            <div className="flex flex-wrap gap-1.5">
              <Tag>Indigo</Tag>
              <Tag>Oversized</Tag>
              <Tag>Denim</Tag>
              <Tag>Workwear</Tag>
            </div>
          </Example>
          <Example label="Outline">
            <div className="flex flex-wrap gap-2">
              <Tag variant="outline">CLO3D</Tag>
              <Tag variant="outline">Available from January</Tag>
            </div>
          </Example>
        </div>
      </Group>

      <Group title="Badge">
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <Example label="Both roles">
            <div className="flex flex-wrap gap-2">
              <Badge>Recruiter</Badge>
              <Badge>Brand</Badge>
            </div>
          </Example>
          <Example label="Beside a viewer, as in Front Row">
            <div className="flex w-full max-w-[340px] flex-col gap-1 border-t border-line py-2.5">
              <span className="flex items-center justify-between gap-3">
                <span className="text-15 font-semibold">Design lead</span>
                <Badge>Recruiter</Badge>
              </span>
              <span className="text-13 text-ink-2">
                D2C womenswear label, Bengaluru. Spent 4 min on Monsoon
              </span>
            </div>
          </Example>
        </div>
      </Group>

      <Group title="Segmented control">
        <SegmentedControlDemo />
      </Group>

      <Group title="In portfolio dark mode">
        <DarkThemeDemo />
      </Group>
    </section>
  );
}
