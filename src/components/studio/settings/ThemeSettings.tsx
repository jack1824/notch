"use client";

import { useState } from "react";
import { savePortfolioTheme } from "@/app/studio/settings/actions";
import { Panel } from "@/components/ui/Panel";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import { settle } from "@/lib/saving";
import type { PortfolioTheme } from "@/lib/types";

// Settings, "Your portfolio page" (round 3, N1 §1b): the public portfolio in light or dark.
// It saves as soon as it changes and shows the new choice at once; if the save fails, the
// old choice comes back and a toast says why. A small sample beside it shows each look: the
// name in the serif on paper or on night, as the portfolio sets it.

const OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

export interface ThemeSettingsProps {
  theme: PortfolioTheme;
  portfolioHref: string;
  fullName: string;
}

export function ThemeSettings({ theme, portfolioHref, fullName }: ThemeSettingsProps) {
  const { toast } = useToast();
  const [shown, setShown] = useState<PortfolioTheme>(theme);
  const [source, setSource] = useState(theme);
  const [pending, setPending] = useState(false);

  // The page refreshed with the saved theme.
  if (theme !== source) {
    setSource(theme);
    setShown(theme);
  }

  async function change(next: PortfolioTheme) {
    if (next === shown || pending) return;
    const before = shown;
    setShown(next);
    setPending(true);
    const result = await settle(savePortfolioTheme(next));
    setPending(false);
    if (!result.ok) {
      setShown(before);
      toast({ title: result.error });
      return;
    }
    toast({ title: "Portfolio theme saved", action: { label: "View portfolio", href: portfolioHref } });
  }

  return (
    <Panel title="Your portfolio page" action={{ label: "View portfolio", href: portfolioHref }}>
      <p className="-mt-1 text-14 text-ink-2">How your public portfolio looks to visitors.</p>
      <div className="flex flex-wrap items-center gap-4">
        <SegmentedControl options={OPTIONS} value={shown} onValueChange={change} aria-label="Portfolio theme" />
        <div aria-hidden="true" className="flex gap-2">
          <Sample dark={false} name={fullName} active={shown === "light"} />
          <Sample dark name={fullName} active={shown === "dark"} />
        </div>
      </div>
    </Panel>
  );
}

function Sample({ dark, name, active }: { dark: boolean; name: string; active: boolean }) {
  // The ring sits outside the sample's own theme, so it is the page's ink on both.
  return (
    <span className={cx("flex", active && "outline-2 outline-offset-2 outline-ink")}>
      <span
        data-theme={dark ? "dark" : undefined}
        className="flex h-14 w-28 items-end border border-line bg-paper px-2.5 pb-1.5 text-ink"
      >
        <span className="truncate font-serif text-18 leading-none">{name}</span>
      </span>
    </span>
  );
}
