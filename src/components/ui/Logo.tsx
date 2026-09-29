import type { ComponentProps } from "react";
import Link from "next/link";

import { cx } from "@/lib/cx";

// The notch mark and the serif wordmark, linking home (docs/DESIGN_SYSTEM.md, Components:
// Logo). Marketing header: 18px mark, 10px gap, 34px wordmark (Main.dc.html:28-31).
// Studio sidebar and footer: 14px mark, 8px gap, 28px wordmark (StudioNav.dc.html:17-20).

export type LogoSize = "marketing" | "app";

const sizes: Record<LogoSize, { mark: number; link: string; wordmark: string }> = {
  marketing: { mark: 18, link: "gap-2.5", wordmark: "text-34 leading-none" },
  app: { mark: 14, link: "gap-2", wordmark: "text-28 leading-none" },
};

export interface LogoProps extends Omit<ComponentProps<typeof Link>, "href" | "children"> {
  size?: LogoSize;
  /**
   * "accent" follows the active project inside the Studio (fill-accent, from --accent);
   * everywhere else the mark is indigo.
   */
  markColor?: "indigo" | "accent";
  /** Defaults to the homepage. */
  href?: ComponentProps<typeof Link>["href"];
}

export function Logo({
  size = "marketing",
  markColor = "indigo",
  href = "/",
  className,
  ...props
}: LogoProps) {
  const { mark, link, wordmark } = sizes[size];
  return (
    <Link
      href={href}
      aria-label="Notch home"
      // The wordmark is 28 to 34px tall; touch-target gives it a 44px tap area without
      // changing the header or sidebar spacing.
      className={cx("inline-flex items-center text-ink touch-target", link, className)}
      {...props}
    >
      <svg
        width={mark}
        height={mark}
        viewBox="0 0 18 18"
        aria-hidden="true"
        className={cx("shrink-0", markColor === "accent" ? "fill-accent" : "fill-indigo")}
      >
        <path d="M1 2 L17 2 L9 16 Z" />
      </svg>
      <span className={cx("font-serif", wordmark)}>Notch</span>
    </Link>
  );
}
