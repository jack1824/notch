"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { CAMERA_MOVES } from "@/components/motion/moves";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Range, Select, TextArea, TextInput } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import { accentStyle } from "@/lib/color";
import type { CameraMove } from "@/lib/types";

// The Studio's form controls, option pills, sheets and toasts on /dev/components (M3). Copy
// comes from the mockups: the motion ad's settings (MotionAd.dc.html:61-90), the capture
// sheet's note (MobileCapture.dc.html:45-46), the Swatchbook's "Add to project"
// (Swatchbook.dc.html:97-102) and the Workbench checklist (Workbench.dc.html:64). The
// section has its own ToastProvider, as the Studio shell has one.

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

const EXAMPLES = "grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3";

// The Workbench checklist ticks in the project color (madder red, Monsoon).
const MONSOON_ACCENT = accentStyle("#8E3328") as CSSProperties;

const LENGTHS = [
  { value: "6", label: "6 s" },
  { value: "10", label: "10 s" },
  { value: "15", label: "15 s" },
] as const;

const FORMATS = [
  { value: "reel", label: "Reel" },
  { value: "story", label: "Story" },
  { value: "square", label: "Square", disabled: true },
] as const;

function FieldsDemo() {
  return (
    <Group title="Text fields">
      <div className={EXAMPLES}>
        <Example label="Medium, ink border, strong label">
          <Field label="Text on the ad" labelStyle="strong">
            <TextInput defaultValue="Monsoon" />
          </Field>
        </Example>
        <Example label="Large, line border, caption label">
          <Field label="Note, optional">
            <TextInput size="lg" border="line" placeholder="What caught your eye?" />
          </Field>
        </Example>
        <Example label="Disabled, with a hint">
          <Field label="Username" hint="Your portfolio address. Set when you sign up." hintId="dev-username-hint">
            <TextInput border="line" defaultValue="aditirao" disabled aria-describedby="dev-username-hint" />
          </Field>
        </Example>
      </div>
    </Group>
  );
}

function TextAreaSelectDemo() {
  return (
    <Group title="Text area and select">
      <div className={EXAMPLES}>
        <Example label="Text area, line border">
          <Field label="Brief">
            <TextArea placeholder="What is the project about, and who is it for?" />
          </Field>
        </Example>
        <Example label="Select, ink border on paper">
          <Field label="Add to project">
            <Select defaultValue="monsoon">
              <option value="monsoon">Monsoon, reworked in khadi</option>
              <option value="kolam">Kolam, knitted</option>
              <option value="someday">Someday</option>
            </Select>
          </Field>
        </Example>
        <Example label="Select, line border on card, disabled">
          <Field label="Template">
            <Select border="line" fill="card" defaultValue="editorial" disabled>
              <option value="editorial">Editorial</option>
            </Select>
          </Field>
        </Example>
      </div>
    </Group>
  );
}

function CheckboxDemo() {
  return (
    <Group title="Checkboxes">
      <div className={EXAMPLES}>
        <Example label="Indigo">
          <div className="flex flex-col lg:gap-3">
            <Checkbox defaultChecked>Add a small Notch credit</Checkbox>
            <Checkbox>Loop the video</Checkbox>
          </div>
        </Example>
        <Example label="Accent, in the project color">
          <div className="flex flex-col lg:gap-3" style={MONSOON_ACCENT}>
            <Checkbox tone="accent" defaultChecked>
              Fabric swatches
            </Checkbox>
            <Checkbox tone="accent">Supplier notes</Checkbox>
          </div>
        </Example>
        <Example label="Disabled">
          <div className="flex flex-col lg:gap-3">
            <Checkbox defaultChecked disabled>
              Project statement
            </Checkbox>
            <Checkbox disabled>Mentor sign-off</Checkbox>
          </div>
        </Example>
      </div>
    </Group>
  );
}

function RangeDemo() {
  const [depth, setDepth] = useState(60);
  return (
    <Group title="Range">
      <div className={EXAMPLES}>
        <Example label="Depth strength, as in the motion ad">
          <Field label="Depth strength" labelStyle="strong">
            <Range
              min={0}
              max={100}
              value={depth}
              aria-valuetext={`${depth}%`}
              onChange={(event) => setDepth(Number(event.target.value))}
            />
          </Field>
          <output className="font-mono text-13 text-ink-2">{depth}%</output>
        </Example>
      </div>
    </Group>
  );
}

function OptionGroupDemo() {
  const [move, setMove] = useState<CameraMove>("orbit");
  const [length, setLength] = useState<(typeof LENGTHS)[number]["value"]>("10");
  const [format, setFormat] = useState<(typeof FORMATS)[number]["value"]>("reel");

  return (
    <Group title="Option pills">
      <div className={EXAMPLES}>
        <Example label="Grid layout, two to a row">
          <div className="flex max-w-[280px] flex-col gap-2">
            <span className="text-14 font-semibold">Camera move</span>
            <OptionGroup
              aria-label="Camera move"
              layout="grid"
              options={CAMERA_MOVES}
              value={move}
              onValueChange={setMove}
            />
          </div>
        </Example>
        <Example label="Row layout">
          <div className="flex flex-col gap-2">
            <span className="text-14 font-semibold">Length</span>
            <OptionGroup aria-label="Length" options={LENGTHS} value={length} onValueChange={setLength} />
          </div>
        </Example>
        <Example label="Row layout, one option disabled">
          <div className="flex flex-col gap-2">
            <span className="text-14 font-semibold">Format</span>
            <OptionGroup aria-label="Format" options={FORMATS} value={format} onValueChange={setFormat} />
          </div>
        </Example>
      </div>
    </Group>
  );
}

function SheetDemo() {
  const { toast } = useToast();
  const [projectOpen, setProjectOpen] = useState(false);
  const [title, setTitle] = useState("");

  function createProject() {
    setProjectOpen(false);
    toast({ title: `Created ${title.trim() || "your new project"}` });
    setTitle("");
  }

  return (
    <Group title="Sheet">
      <p className="max-w-[620px] text-14 text-ink-2">
        A bottom sheet on phones and a centered panel from 768px. Focus moves in and stays
        there, Escape or a click outside closes it, and focus returns to the button.
      </p>
      <div className="flex flex-wrap gap-4">
        <Sheet
          title="Add a note"
          description="It goes to your Swatchbook."
          trigger={
            <Button variant="outline" size="md">
              Add a note
            </Button>
          }
        >
          <Field label="Note">
            <TextArea placeholder="What caught your eye?" />
          </Field>
          <SheetClose asChild>
            <Button size="xl" className="w-full" onClick={() => toast({ title: "Saved to Swatchbook" })}>
              Save to Swatchbook
            </Button>
          </SheetClose>
        </Sheet>

        <Sheet
          open={projectOpen}
          onOpenChange={setProjectOpen}
          size="md"
          title="New project"
          description="Give it a working title. You can rename it later."
          trigger={
            <Button variant="quiet" size="md">
              New project
            </Button>
          }
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              createProject();
            }}
          >
            <Field label="Project name">
              <TextInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Kolam, knitted" />
            </Field>
            <div className="flex flex-wrap justify-end gap-3">
              <SheetClose asChild>
                <Button variant="outline">Cancel</Button>
              </SheetClose>
              <Button type="submit">Create project</Button>
            </div>
          </form>
        </Sheet>
      </div>
    </Group>
  );
}

function ToastDemo() {
  const { toast } = useToast();
  return (
    <Group title="Toast">
      <p className="max-w-[620px] text-14 text-ink-2">
        Bottom center from 1024px, at the top on phones. Each stays five seconds, eight with a
        link, pauses while hovered or focused, and closes with Escape or a swipe. F8 moves focus
        to the stack, and Tab then reaches its link and Dismiss.
      </p>
      <div className="flex flex-wrap gap-4">
        <Button variant="outline" onClick={() => toast({ title: "Saved to Swatchbook" })}>
          Show a toast
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              title: "Published",
              action: { label: "View page", href: "/aditirao/monsoon-reworked-in-khadi" },
            })
          }
        >
          Show a toast with a link
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              title: "Render video is coming soon",
              description: "It will turn this preview into a video you can post as a Reel.",
            })
          }
        >
          Show a toast with a description
        </Button>
      </div>
    </Group>
  );
}

export function StudioControlsSection() {
  return (
    <ToastProvider>
      <section aria-labelledby="studio-controls-title" className="flex flex-col gap-10">
        <h2 id="studio-controls-title" className="font-serif text-34">
          Fields, option pills, sheets and toasts
        </h2>
        <FieldsDemo />
        <TextAreaSelectDemo />
        <CheckboxDemo />
        <RangeDemo />
        <OptionGroupDemo />
        <SheetDemo />
        <ToastDemo />
      </section>
    </ToastProvider>
  );
}
