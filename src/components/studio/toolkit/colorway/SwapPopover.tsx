"use client";

import { CircleAlert } from "lucide-react";
import { Popover } from "radix-ui";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ColorDot } from "@/components/ui/ColorDot";
import { TextInput } from "@/components/ui/Field";
import { HEX_HINT, manualColor } from "@/lib/colorway";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";

// A manual swap in the selected colorway's mapping (docs/mockups/README-v2.md: "mapping of
// source colors to target palettes, with per-color locks"): the row's target swatch opens a
// small panel with the palette's colors and a field for any hex. A pick is set and locked
// (pickTarget in src/lib/colorway), so "Regenerate unlocked" keeps it. Radix Popover: focus
// moves in, Escape closes it and focus returns to the swatch.

export interface SwapPopoverProps {
  /** "Background", "Madder red": the row being changed. */
  part: string;
  current: PaletteColor;
  /** The colors to offer first: the chosen palette source's. */
  colors: readonly PaletteColor[];
  /** Off on the original, which keeps the print's own colors. */
  disabled?: boolean;
  onPick: (color: PaletteColor) => void;
}

export function SwapPopover({ part, current, colors, disabled = false, onPick }: SwapPopoverProps) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const hintId = useId();

  function pick(color: PaletteColor) {
    onPick(color);
    setOpen(false);
    setHex("");
    setProblem(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const color = manualColor(hex);
    if (!color) {
      setProblem(HEX_HINT);
      return;
    }
    pick(color);
  }

  const swatch = (
    <span
      aria-hidden="true"
      className="absolute inset-0 border border-line forced-color-adjust-none"
      style={{ backgroundColor: current.hex }}
    />
  );

  if (disabled) {
    return (
      <span className="relative block size-7 shrink-0" role="img" aria-label={`${current.name}, ${current.hex}`}>
        {swatch}
      </span>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`Change ${part}: now ${current.name}, ${current.hex}`}
        className="touch-target relative block size-7 shrink-0 cursor-pointer transition-transform hover:scale-105"
      >
        {swatch}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="left"
          align="start"
          sideOffset={10}
          collisionPadding={16}
          className={cx(
            "z-50 flex w-[272px] max-w-[calc(100vw-32px)] flex-col gap-3 border border-line bg-card p-4 text-ink shadow-card",
            "data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out",
          )}
        >
          <p className="text-13 font-semibold">Change {part}</p>
          {colors.length > 0 ? (
            <div role="group" aria-label="Palette colors" className="flex flex-wrap gap-2 pt-1 pointer-coarse:gap-4">
              {colors.map((color) => (
                <ColorDot
                  key={color.hex}
                  shape="square"
                  name={`${color.name}, ${color.hex}`}
                  hex={color.hex}
                  onClick={() => pick(color)}
                />
              ))}
            </div>
          ) : null}
          <form onSubmit={submit} className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5">
              <span className="text-13 text-ink-2">Any color, as a hex code</span>
              <span className="flex gap-2">
                <TextInput
                  value={hex}
                  onChange={(event) => {
                    setHex(event.target.value);
                    setProblem(null);
                  }}
                  placeholder="#8E3328"
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={problem ? hintId : undefined}
                  className="font-mono text-14"
                />
                <Button type="submit" variant="outline" size="md">
                  Use
                </Button>
              </span>
            </label>
            {problem ? (
              <span id={hintId} role="alert" className="flex items-start gap-1.5 text-13 text-ink">
                <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
                {problem}
              </span>
            ) : null}
          </form>
          <p className="text-12 text-ink-2">The color you pick is locked, so regenerating keeps it.</p>
          <Popover.Arrow className="fill-line" width={12} height={6} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
