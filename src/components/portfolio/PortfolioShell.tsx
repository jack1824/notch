import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";
import type { PortfolioTemplate } from "@/lib/templates";
import type { PortfolioTheme } from "@/lib/types";

import { templateFontVariables } from "./template-fonts";
import { templateLook, templateSheet } from "./template-look";

export interface PortfolioShellProps extends ComponentProps<"div"> {
  /** The student's portfolio_theme. Dark follows data-theme, never the OS setting. */
  theme: PortfolioTheme;
  /**
   * The project's portfolio template, on a project page. Any but Editorial re-themes the
   * page (template-look.ts) and decides light or dark itself; Editorial, or none (the
   * portfolio home), is the approved page in the student's theme.
   */
  template?: PortfolioTemplate;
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

// Printing (the portfolio home's "Download PDF", and any page a visitor prints). The sheet
// has no margins (@page below) and the canvas is the only fill: the shell and the body go
// transparent and the root prints its
// background exactly, even with the browser's background graphics off. So the portfolio's
// own color covers every whole sheet, with no white frame and no seam where the shell ends
// on the last page. The root's exact is inherited by every picture and swatch, whose
// colors are the content. The shell's 12mm top and bottom padding repeats on each sheet
// (box-decoration-break: clone), so no page starts or ends at the paper's edge.
const print =
  "print:bg-transparent print:py-[12mm] print:[box-decoration-break:clone] print:[:root:has(&)]:[print-color-adjust:exact] print:[body:has(&)]:bg-transparent";

// With no side margins, Letter (816px) and A4 (794px) lay out at the md breakpoint (768),
// the tablet layout, rather than the phone one, and the shell's 80px side padding is the
// margin. A plain <style>, not a hoisted one, so the rule leaves with the shell when a
// visitor moves on to another page.
const PAGE_RULE = "@page { margin: 0; }";

/**
 * The public portfolio surface (docs/SCREENS.md, 2): the quietest one. Portfolio white
 * (#FAFAF8), or its dark value when the student chose dark, and no Notch chrome at all:
 * the only trace of the platform is "Made with Notch" in PortfolioFooter. A project page
 * wears the project's portfolio template instead (`template`, round 3 M7): every token,
 * the serif headings and the canvas take the template's look; Editorial stays this page.
 *
 * A column, so the footer (which pushes itself down with mt-auto) sits at the bottom of the
 * window on a short page. Pictures are color fills, so printing keeps backgrounds exact:
 * without it the browser's "Save as PDF" drops every project tile.
 */
export function PortfolioShell({ theme, template, className, children, ...props }: PortfolioShellProps) {
  const look = template ? templateLook(template) : null;
  if (look) {
    // A template's page: its own colors, faces and canvas, scoped to this shell
    // (data-template), in place of the theme's canvas classes.
    return (
      <div
        data-template={look.id}
        data-theme={look.theme}
        {...props}
        className={cx(
          "flex min-h-dvh flex-col bg-portfolio text-ink [print-color-adjust:exact]",
          templateFontVariables,
          print,
          className,
        )}
      >
        <style>{`${PAGE_RULE}\n${templateSheet(look)}`}</style>
        {children}
      </div>
    );
  }
  return (
    <div
      data-theme={theme}
      {...props}
      className={cx(
        "flex min-h-dvh flex-col bg-portfolio text-ink [print-color-adjust:exact]",
        canvas[theme],
        print,
        className,
      )}
    >
      <style>{PAGE_RULE}</style>
      {children}
    </div>
  );
}
