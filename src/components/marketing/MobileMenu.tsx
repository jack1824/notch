"use client";

import { useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Dialog } from "radix-ui";

import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

// The marketing nav on phones and tablets (docs/SCREENS.md, Homepage, Mobile: "nav collapses
// to a menu button"). A Radix Dialog shown as a full-width sheet from the top: the header row
// again (logo, and a close button where the menu button was), the nav links as rows, then
// "Log in" and the primary button at full width. Radix traps focus, closes on Escape and on
// a tap outside, and returns focus to the menu button. A link closes the menu too.
//
// Motion is quick feedback (docs/DESIGN_SYSTEM.md, Motion): the sheet fades in and drops 8px
// over 180ms on the Notch ease, and leaves the same way; the scrim fades. Radix keeps a
// closing dialog mounted only while a CSS animation runs, so these are keyframe animations
// keyed on data-state (not transitions), hoisted into the head once by React's precedence
// prop, as in MotionPreviewDialog. None of it plays under reduced motion.

const KEYFRAMES =
  "@keyframes notch-sheet-in{from{opacity:0;transform:translateY(-8px)}}" +
  "@keyframes notch-sheet-out{to{opacity:0;transform:translateY(-8px)}}" +
  "@keyframes notch-scrim-in{from{opacity:0}}" +
  "@keyframes notch-scrim-out{to{opacity:0}}";

const SHEET_MOTION =
  "motion-safe:data-[state=open]:animate-[notch-sheet-in_180ms_var(--ease-notch)] motion-safe:data-[state=closed]:animate-[notch-sheet-out_180ms_var(--ease-notch)_forwards]";

const SCRIM_MOTION =
  "motion-safe:data-[state=open]:animate-[notch-scrim-in_180ms_var(--ease-notch)] motion-safe:data-[state=closed]:animate-[notch-scrim-out_180ms_var(--ease-notch)_forwards]";

const ROW =
  "flex min-h-13 items-center text-18 font-medium text-ink transition-colors hover:text-indigo";

export interface NavLink {
  label: string;
  /** A route ("/aditirao") or an anchor on the homepage ("#brands"). */
  href: string;
}

export interface MobileMenuProps {
  links: NavLink[];
  /** Classes for the menu button, such as hiding it where the full nav shows. */
  className?: string;
}

export function MobileMenu({ links, className }: MobileMenuProps) {
  const [open, setOpen] = useState(false);
  // Set when a link closes the menu, so focus does not go back to the menu button: that would
  // scroll the page back up to the header right after a jump to an anchor.
  const navigated = useRef(false);

  function onOpenChange(next: boolean) {
    if (next) navigated.current = false;
    setOpen(next);
  }

  function onNavigate(event: MouseEvent<HTMLAnchorElement>) {
    // A modified click opens a new tab or window and leaves this page as it is.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    navigated.current = true;
    setOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <style href="notch-sheet-motion" precedence="default">
        {KEYFRAMES}
      </style>
      <Dialog.Trigger asChild>
        <Button
          variant="quiet"
          size="header"
          icon={Menu}
          aria-label="Open menu"
          className={className}
        />
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className={`fixed inset-0 z-50 bg-night/30 ${SCRIM_MOTION}`} />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            if (navigated.current) event.preventDefault();
          }}
          className={`fixed inset-x-0 top-0 z-50 max-h-dvh overflow-y-auto overscroll-contain border-b border-line bg-paper ${SHEET_MOTION}`}
        >
          <Dialog.Title className="sr-only">Menu</Dialog.Title>

          <div className="flex h-16 items-center justify-between px-5 md:h-21 md:px-16">
            <Logo onClick={onNavigate} />
            <Dialog.Close asChild>
              <Button variant="quiet" size="header" icon={X} aria-label="Close menu" />
            </Dialog.Close>
          </div>

          <nav aria-label="Main" className="px-5 md:px-16">
            <ul className="border-t border-line">
              {links.map(({ label, href }) => (
                <li key={href} className="border-b border-line">
                  {href.startsWith("#") ? (
                    <a href={href} onClick={onNavigate} className={ROW}>
                      {label}
                    </a>
                  ) : (
                    <Link href={href} onClick={onNavigate} className={ROW}>
                      {label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-col gap-3 px-5 pt-6 pb-8 md:flex-row md:px-16">
            <Button asChild variant="outline" size="lg" className="w-full md:w-auto">
              <Link href="/login" onClick={onNavigate}>
                Log in
              </Link>
            </Button>
            <Button asChild size="lg" className="w-full md:w-auto">
              <Link href="/login" onClick={onNavigate}>
                Start your portfolio
              </Link>
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
