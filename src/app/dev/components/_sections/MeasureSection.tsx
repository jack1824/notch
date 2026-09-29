import type { ReactNode } from "react";
import { Ruler } from "@/components/ui/Ruler";
import { RulerDrawIn } from "@/components/ui/RulerDrawIn";
import { SpecLabel } from "@/components/ui/SpecLabel";
import { Tape } from "@/components/ui/Tape";
import { projectStages, projects } from "@/lib/mock";
import { projectProgress } from "@/lib/progress";
import { AnnotationDemo } from "./AnnotationDemo";

// Tape, Ruler, RulerDrawIn and SpecLabel on /dev/components. The three middle tapes are
// Aditi's projects, measured by src/lib/progress.ts (21.4%, 50% and 78.6%), with an empty
// and a full tape either side.

// caption is the visible demo label; subject names the tape for screen readers.
const TAPES = [
  { value: 0, caption: "a project just started", subject: "New project" },
  ...[...projects]
    .map((project) => ({
      value: projectProgress(projectStages.filter((stage) => stage.project_id === project.id)),
      caption: project.title,
      subject: project.title,
    }))
    .sort((a, b) => a.value - b.value),
  { value: 1, caption: "every stage done", subject: "Finished project" },
];

const MONSOON = TAPES[3];

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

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

export function MeasureSection() {
  return (
    <section aria-labelledby="measure-title" className="flex flex-col gap-12">
      <h2 id="measure-title" className="font-serif text-34">
        Tape, ruler and spec labels
      </h2>

      <Group title="Tape, small">
        <div className="grid max-w-[1040px] gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {TAPES.map(({ value, caption, subject }) => (
            <Example key={caption} label={`${percent(value)}, ${caption}`}>
              <Tape value={value} size="sm" label={`${subject} progress`} />
            </Example>
          ))}
        </div>
      </Group>

      <Group title="Tape, large">
        <div className="flex max-w-[1040px] flex-col gap-6">
          {TAPES.map(({ value, caption, subject }) => (
            <Example key={caption} label={`${percent(value)}, ${caption}`}>
              <Tape value={value} size="lg" label={`${subject} stage track`} />
            </Example>
          ))}
        </div>
      </Group>

      <Group title="Tape on a dark surface">
        <div data-surface="dark" className="flex max-w-[1040px] flex-col gap-6 bg-night p-6">
          <Example label="Small, the ticks stay dark on the tape">
            <Tape value={MONSOON.value} size="sm" label={`${MONSOON.subject} progress, dark`} />
          </Example>
          <Example label="Large, the border follows the surface">
            <Tape value={MONSOON.value} size="lg" label={`${MONSOON.subject} stage track, dark`} />
          </Example>
        </div>
      </Group>

      <Group title="Ruler">
        <div className="flex max-w-[1040px] flex-col gap-8">
          <Example label="Static divider">
            <Ruler />
          </Example>
          <Example label="Draws in once when it scrolls into view">
            <RulerDrawIn />
          </Example>
          <div data-surface="dark" className="bg-night p-6">
            <Example label="On a dark surface">
              <Ruler />
            </Example>
          </div>
        </div>
      </Group>

      <Group title="Spec label">
        <div className="flex flex-col gap-8">
          <Example label="On paper, without and with a leader on each side">
            <div className="flex flex-col items-start gap-4">
              <SpecLabel>CB length 104 cm</SpecLabel>
              <SpecLabel leader={{ length: 120, side: "end" }}>Neckline, hand-rolled edge</SpecLabel>
              <SpecLabel leader={{ length: 120, side: "start" }}>Bagru hand-block print</SpecLabel>
            </div>
          </Example>

          <Example label="On a dotted canvas, the chip takes the canvas color">
            <div className="flex max-w-[520px] flex-col items-start gap-4 border border-line bg-canvas p-6 pattern-dots">
              <SpecLabel surface="canvas">Look 3, front flat</SpecLabel>
              <SpecLabel surface="canvas" leader={{ length: 80, side: "end" }}>
                Khadi, 60s count
              </SpecLabel>
              <SpecLabel surface="canvas" leader={{ length: 80, side: "start" }}>
                Invisible zip at CB
              </SpecLabel>
            </div>
          </Example>

          <Example label="On a card">
            <div className="flex max-w-[520px] flex-col items-start gap-4 border border-line bg-card p-6">
              <SpecLabel surface="card">Sleeve length 25 cm</SpecLabel>
              <SpecLabel surface="card" leader={{ length: 48, side: "end" }}>
                Hem sweep 220 cm
              </SpecLabel>
            </div>
          </Example>
        </div>
      </Group>

      <Group title="Annotation, animated">
        <Example label="The outline draws in, then each leader grows from the garment and its label fades in. With reduced motion it shows at once.">
          <AnnotationDemo />
        </Example>
      </Group>
    </section>
  );
}
