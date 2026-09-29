"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useCapture } from "@/components/studio/StudioUI";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

// Today for a new student (docs/SCREENS.md §4, empty state): the panels give way to the core
// loop in three numbered steps, each with the one button that starts it.

export interface TodayEmptyProps {
  className?: string;
}

interface Step {
  number: string;
  title: string;
  text: string;
}

const STEPS: [Step, Step, Step] = [
  {
    number: "01",
    title: "Collect",
    text: "Photograph a fabric, a wall or a museum label, and it lands in your Swatchbook.",
  },
  {
    number: "02",
    title: "Create",
    text: "Give an idea a name and a color, then build it stage by stage on the Workbench.",
  },
  {
    number: "03",
    title: "Publish",
    text: "When a project is ready, publish it as a portfolio page that brands can find.",
  },
];

export function TodayEmpty({ className }: TodayEmptyProps) {
  const capture = useCapture();
  const [collect, create, publish] = STEPS;

  return (
    <Panel title="Start here" padding={22} className={className}>
      <ol className="grid gap-8 md:grid-cols-3 md:gap-5.5">
        <StepItem step={collect}>
          <Button variant="primary" size="md" onClick={capture.open}>
            Save your first reference
          </Button>
        </StepItem>
        <StepItem step={create}>
          <Button asChild variant="outline" size="md">
            <Link href="/studio/workbench?new=1">Create a project</Link>
          </Button>
        </StepItem>
        <StepItem step={publish}>
          <Button asChild variant="outline" size="md">
            <Link href="/studio/workbench">Publish it</Link>
          </Button>
        </StepItem>
      </ol>
    </Panel>
  );
}

function StepItem({ step, children }: { step: Step; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 border-t-2 border-ink pt-4.5">
      <span className="font-mono text-13 text-indigo">{step.number}</span>
      <h3 className="text-20 font-semibold">{step.title}</h3>
      <p className="text-15 text-ink-2">{step.text}</p>
      <div className="mt-auto flex pt-1">{children}</div>
    </li>
  );
}
