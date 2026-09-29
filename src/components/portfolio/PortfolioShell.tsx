import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";
import type { PortfolioTheme } from "@/lib/types";

export interface PortfolioShellProps extends ComponentProps<"div"> {
  /** The student's portfolio_theme. Dark follows data-theme, never the OS setting. */
  theme: PortfolioTheme;
}

// The page behind the shell (the html canvas) is paper. It shows when a phone or trackpad
// bounces past the top or bottom of the page, and it sets the scrollbar colors, so while a
// shell is on the page the canvas takes the portfolio's own background and color scheme.
// :has() stops matching as soon as the shell unmounts, so other pages keep paper. The dark
// canvas is night (#17181F), the nearest token to dark portfolio (#15161C) that does not
// flip: at the root, --portfolio still holds its light value.
const canvas: Record<PortfolioTheme, string> = {
  light: "[:root:has(&)]:bg-portfolio",
  dark: "[:root:has(&)]:bg-night [:root:has(&)]:scheme-dark",
};

/**
 * The public portfolio surface (docs/SCREENS.md, 2): the quietest one. Portfolio white
 * (#FAFAF8), or its dark value when the student chose dark, and no Notch chrome at all:
 * the only trace of the platform is "Made with Notch" in PortfolioFooter.
 *
 * A column, so the footer (which pushes itself down with mt-auto) sits at the bottom of the
 * window on a short page. Pictures are color fills, so printing keeps backgrounds exact:
 * without it the browser's "Save as PDF" drops every project tile.
 */
export function PortfolioShell({ theme, className, children, ...props }: PortfolioShellProps) {
  return (
    <div
      data-theme={theme}
      {...props}
      className={cx(
        "flex min-h-dvh flex-col bg-portfolio text-ink [print-color-adjust:exact]",
        canvas[theme],
        className,
      )}
    >
      {children}
    </div>
  );
}
