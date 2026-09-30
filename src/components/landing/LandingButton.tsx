"use client";

import Link from "next/link";
import { useRef, type ComponentProps } from "react";
import { cx } from "@/lib/cx";
import { useMagnetic } from "./useMagnetic";

// The landing page's pill links (landing.html:56-62, :72, :555): `.btn` outlined in ink that
// fills with ink on hover, and `.btn-p` in indigo. Sizes: "nav" 44px, 14px, padding 20
// (:72); "lg" 48px, 15px, padding 24 (:56); "xl" 56px, 16px, padding 32 (the closing call to
// action, :555). A hash link stays a plain <a> so the page's smooth scroll can take it; a
// route uses next/link. `magnetic` adds the pointer lean (useMagnetic).

const SIZE = {
  nav: "min-h-11 px-5 text-14",
  lg: "min-h-12 px-6 text-15",
  xl: "min-h-14 px-8 text-16",
} as const;

const VARIANT = {
  // White on indigo (10.1:1); in dark mode on-indigo turns dark on the light indigo.
  primary: "border-indigo bg-indigo text-on-indigo hover:border-indigo-hover hover:bg-indigo-hover",
  outline: "border-ink text-ink hover:bg-ink hover:text-paper",
} as const;

export interface LandingButtonProps extends Omit<ComponentProps<"a">, "href"> {
  href: string;
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
  magnetic?: boolean;
}

export function LandingButton({
  href,
  variant = "outline",
  size = "lg",
  magnetic = false,
  className,
  children,
  ...rest
}: LandingButtonProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  useMagnetic(ref, magnetic);

  const classes = cx(
    "inline-flex items-center justify-center gap-2.5 rounded-full border font-semibold leading-none whitespace-nowrap no-underline",
    "transition-colors duration-200",
    magnetic && "will-change-transform",
    SIZE[size],
    VARIANT[variant],
    className,
  );

  if (href.startsWith("#")) {
    return (
      <a ref={ref} href={href} className={classes} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link ref={ref} href={href} className={classes} {...rest}>
      {children}
    </Link>
  );
}
