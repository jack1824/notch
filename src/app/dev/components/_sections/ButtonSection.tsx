"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Download, Plus, Rotate3d, ZoomIn, ZoomOut } from "lucide-react";

import {
  Button,
  buttonClasses,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { WHITE, accentFor, accentStyle, contrastRatio } from "@/lib/color";
import { COLORS, aditi } from "@/lib/mock";

// /dev/components: Logo and Button in every variant, size and state. A client component
// because of the aria-disabled examples: their Button attaches click guards, and a server
// component cannot pass a function to a DOM element.

const lightVariants: { variant: ButtonVariant; label: string; note: string }[] = [
  { variant: "primary", label: "Publish web portfolio", note: "Primary" },
  { variant: "accent", label: "Publish to portfolio", note: "Accent, the project color" },
  { variant: "outline", label: "Preview portfolio page", note: "Outline" },
  { variant: "quiet", label: "Import Pinterest boards", note: "Quiet" },
  { variant: "dark", label: "Get in touch", note: "Dark" },
  {
    variant: "assistant",
    label: "Ask the Assistant",
    note: "Assistant: dashed indigo border with the indigo notch mark, never the project accent",
  },
];

const sizes: { size: ButtonSize; note: string }[] = [
  { size: "sm", note: "Small, 40px with a 44px tap area on touch screens" },
  { size: "md", note: "Medium, 44px" },
  { size: "header", note: "Header, 44px with 15px text, for the marketing and portfolio headers" },
  { size: "lg", note: "Large, 48px" },
  { size: "xl", note: "Extra large, 52px" },
];

/** A project color and the accent the Studio would use for it. */
function accentSample(color: { name: string; hex: string }) {
  const accent = accentFor(color.hex);
  return {
    ...color,
    accent,
    rawContrast: contrastRatio(color.hex, WHITE).toFixed(1),
    accentContrast: contrastRatio(accent, WHITE).toFixed(1),
    darkened: accent !== color.hex.toUpperCase(),
  };
}

const accentSamples = [accentSample(COLORS.madderRed), accentSample(COLORS.turmeric)];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-15 font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="max-w-[600px] text-13 text-chalk">{children}</p>;
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

export function ButtonSection() {
  return (
    <section aria-labelledby="buttons-title" className="flex flex-col gap-10">
      <h2 id="buttons-title" className="font-serif text-34">
        Logo and buttons
      </h2>

      <Group title="Logo">
        <div className="flex flex-col gap-2">
          <Note>Marketing header, 18px mark and 34px wordmark</Note>
          <Row>
            <Logo />
          </Row>
        </div>
        <div className="flex flex-col gap-2">
          <Note>Studio sidebar and footer, 14px mark and 28px wordmark</Note>
          <Row>
            <Logo size="app" />
          </Row>
        </div>
        <div
          className="flex flex-col gap-2"
          style={accentStyle(COLORS.madderRed.hex) as CSSProperties}
        >
          <Note>In the Studio the mark follows the active project, here Madder red</Note>
          <Row>
            <Logo size="app" markColor="accent" />
          </Row>
        </div>
        <div data-surface="dark" className="flex flex-col gap-2 bg-night p-6">
          <Note>On a dark surface the wordmark and mark switch to their light values</Note>
          <Row>
            <Logo />
          </Row>
        </div>
      </Group>

      <Group title="Variants">
        <Row>
          {lightVariants.map(({ variant, label }) => (
            <Button key={variant} variant={variant}>
              {label}
            </Button>
          ))}
        </Row>
        <Note>
          Primary, accent, outline, quiet, dark and assistant, at the default medium size. Hover shifts
          each one to a neighboring token; a press drops it by 1px unless reduced motion is on.
        </Note>
      </Group>

      <Group title="Sizes">
        {lightVariants.map(({ variant, label, note }) => (
          <div key={variant} className="flex flex-col gap-2">
            <Note>{note}</Note>
            <Row>
              {sizes.map(({ size }) => (
                <Button key={size} variant={variant} size={size}>
                  {label}
                </Button>
              ))}
            </Row>
          </div>
        ))}
        <Note>{sizes.map(({ note }) => note).join(". ")}.</Note>
      </Group>

      <Group title="With icons">
        <Row>
          <Button variant="quiet" size="sm" icon={Download}>
            Import Pinterest boards
          </Button>
          <Button variant="outline" size="sm" icon={Rotate3d} className="bg-card">
            Turn in 3D
          </Button>
          <Button variant="primary" size="lg" icon={Plus}>
            New project
          </Button>
          <Button variant="outline" size="lg" iconEnd={Download}>
            Save PDF
          </Button>
        </Row>
        <Note>Leading or trailing lucide icon, 16px up to medium and 18px from large</Note>
        <Row>
          <Button variant="quiet" size="sm" icon={ZoomOut} aria-label="Zoom out" />
          <Button variant="quiet" size="sm" icon={ZoomIn} aria-label="Zoom in" />
          <Button variant="outline" icon={Plus} aria-label="Add a callout" />
          <Button variant="primary" size="lg" icon={Plus} aria-label="New project" />
        </Row>
        <Note>Icon only: a circle as tall as the size, always with an aria-label</Note>
      </Group>

      <Group title="As a link">
        <Row>
          <Button asChild size="lg">
            <Link href="/studio">Start your portfolio</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={`/${aditi.username}`}>Preview portfolio page</Link>
          </Button>
          <Link href={`/${aditi.username}`} className={buttonClasses({ variant: "dark" })}>
            Get in touch
          </Link>
        </Row>
        <Note>
          The first two use asChild on a next/link; the last is a plain link styled with
          buttonClasses
        </Note>
      </Group>

      <Group title="Disabled">
        <Row>
          {lightVariants.map(({ variant, label }) => (
            <Button key={variant} variant={variant} disabled>
              {label}
            </Button>
          ))}
        </Row>
        <Note>
          Every light variant disables to the same readable colors: paper-2 fill, line border
          and chalk text at 4.7:1. Each keeps its own weight. No hover, no press.
        </Note>
      </Group>

      <Group title="Disabled but still focusable">
        <Row>
          <Button aria-disabled>Publish web portfolio</Button>
          <Button asChild variant="outline" aria-disabled>
            <Link href={`/${aditi.username}`}>Preview portfolio page</Link>
          </Button>
        </Row>
        <Note>
          With aria-disabled the button looks disabled but stays in the tab order, so a screen
          reader can still reach it and say why it is off. A click, Enter or Space does
          nothing, and the link does not open.
        </Note>
      </Group>

      <Group title="On a dark surface">
        <div data-surface="dark" className="flex flex-col gap-4 bg-night p-6">
          <Row>
            <Button variant="onDark" size="lg">
              Start hiring
            </Button>
            <Button variant="onDarkOutline" size="lg">
              See pricing
            </Button>
          </Row>
          <Note>The brand band, large</Note>
          <Row>
            <Button variant="onDark">Move it to the top</Button>
            <Button variant="onDarkOutline">See analytics</Button>
            <Button variant="onDark" size="sm">
              Reorder portfolio
            </Button>
            <Button variant="onDarkOutline" size="sm">
              Not now
            </Button>
          </Row>
          <Note>A dark panel, medium and small</Note>
          <Row>
            <Button variant="onDark" disabled>
              Move it to the top
            </Button>
            <Button variant="onDarkOutline" disabled>
              See analytics
            </Button>
          </Row>
          <Note>Disabled on dark: line border and chalk text at 6.5:1</Note>
        </div>
      </Group>

      <Group title="On a dark-theme portfolio page">
        <div data-theme="dark" className="flex flex-col gap-4 bg-paper p-6">
          <Row>
            <Button>Publish web portfolio</Button>
            <Button variant="outline">Download PDF</Button>
            <Button variant="dark">Get in touch</Button>
            <Button variant="onDark">Move it to the top</Button>
            <Button variant="onDarkOutline">See analytics</Button>
          </Row>
          <Note>
            With portfolio_theme set to dark, primary text turns dark on the light indigo, the
            dark button inverts, and the on-dark pair still reads
          </Note>
        </div>
      </Group>

      <Group title="Accent follows the project">
        {accentSamples.map((sample) => (
          <div
            key={sample.name}
            className="flex flex-col gap-2"
            style={accentStyle(sample.hex) as CSSProperties}
          >
            <Row>
              <span
                aria-hidden="true"
                className="size-10 shrink-0 border border-line"
                style={{ backgroundColor: sample.hex }}
              />
              <Button variant="accent">Publish to portfolio</Button>
              <Button variant="accent" size="lg" icon={Plus}>
                Add a look
              </Button>
            </Row>
            <Note>
              {sample.darkened
                ? `${sample.name} gives white text only ${sample.rawContrast}:1, so the accent is darkened in 15 percent steps to ${sample.accent}, which reads at ${sample.accentContrast}:1.`
                : `${sample.name} gives white text ${sample.rawContrast}:1, so the accent is the project color itself.`}
            </Note>
          </div>
        ))}
      </Group>
    </section>
  );
}
