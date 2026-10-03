"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { Toast as RadixToast } from "radix-ui";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";

// Short confirmations after an action ("Added to Monsoon, reworked in khadi", "Published"),
// with at most one link ("View page"). Built on Radix Toast: announced politely to screen
// readers (a status, as type "background"), paused while hovered or focused, dismissed with
// Escape or a swipe, and reachable with F8, which shows a focus ring around the stack. One
// with a link stays 8 seconds, time to reach it; the rest 5. A night bar with light text,
// square like the panels; no shadow. A 1px chalk-fixed border gives it an edge where it
// lands on a dark area (the motion ad's stage). Bottom center on desktop, clear of the
// capture button; on phones at the top, clear of the tab bar and the capture button.

export interface ToastOptions {
  /** One plain sentence: what just happened. */
  title: string;
  description?: string;
  /**
   * A link to where the result is, e.g. { label: "View page", href: "/aditirao/monsoon" }, or
   * a button that takes the action back, e.g. { label: "Undo", onClick }.
   */
  action?: { label: string; href: string } | { label: string; onClick: () => void };
}

interface ToastEntry extends ToastOptions {
  id: number;
  open: boolean;
}

const ToastContext = createContext<((options: ToastOptions) => void) | null>(null);

/** How long a toast stays, in ms: longer when it carries a link to reach. */
const DURATION = 5000;
const DURATION_WITH_ACTION = 8000;

/** Holds the toasts for everything inside it. The Studio shell renders one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(0);

  const show = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    // Keep at most three; a newer one pushes the oldest out.
    setToasts((list) => [...list.slice(-2), { ...options, id, open: true }]);
  }, []);

  function close(id: number) {
    setToasts((list) => list.map((toast) => (toast.id === id ? { ...toast, open: false } : toast)));
    // Remove it after its exit animation.
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 200);
  }

  return (
    <ToastContext.Provider value={show}>
      <RadixToast.Provider duration={DURATION} swipeDirection="right" label="Notifications">
        {children}
        {toasts.map((toast) => (
          <RadixToast.Root
            key={toast.id}
            type="background"
            duration={toast.action ? DURATION_WITH_ACTION : undefined}
            open={toast.open}
            onOpenChange={(open) => {
              if (!open) close(toast.id);
            }}
            data-surface="dark"
            className={cx(
              "flex items-center gap-4 border border-chalk-fixed bg-night py-2.5 pr-2 pl-4 text-14 text-ink",
              "data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out",
              "data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-[swipe=cancel]:translate-x-0 data-[swipe=cancel]:transition-transform data-[swipe=end]:animate-fade-out",
            )}
          >
            {/* The spaces between the parts keep the announcement's words apart ("Published
                View page"); in a flex row they take no room. */}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-1">
              <RadixToast.Title className="font-semibold">{toast.title}</RadixToast.Title>{" "}
              {toast.description ? (
                <RadixToast.Description className="text-13 text-ink-2">{toast.description}</RadixToast.Description>
              ) : null}
            </div>{" "}
            {toast.action ? (
              // Read out after the title in place of the link: how to reach it, not its address.
              <RadixToast.Action altText={`${toast.action.label}, press F8 to reach it`} asChild>
                {"href" in toast.action ? (
                  <Link
                    href={toast.action.href}
                    className="touch-target shrink-0 text-14 font-semibold whitespace-nowrap text-indigo-hover hover:underline"
                  >
                    {toast.action.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={toast.action.onClick}
                    className="touch-target shrink-0 cursor-pointer text-14 font-semibold whitespace-nowrap text-indigo-hover hover:underline"
                  >
                    {toast.action.label}
                  </button>
                )}
              </RadixToast.Action>
            ) : null}
            <RadixToast.Close
              aria-label="Dismiss"
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:text-ink touch-target"
            >
              <X size={16} strokeWidth={1.75} aria-hidden />
            </RadixToast.Close>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport
          className={cx(
            // F8 focuses the stack: the global focus ring shows around it (none while empty).
            "fixed left-1/2 z-50 flex w-[400px] max-w-[calc(100vw-32px)] -translate-x-1/2 flex-col gap-2 empty:outline-none",
            "top-[calc(env(safe-area-inset-top)+68px)] lg:top-auto lg:bottom-7",
          )}
        />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}

/** `const { toast } = useToast(); toast({ title: "Saved to Swatchbook" })`. Needs a ToastProvider above. */
export function useToast(): { toast: (options: ToastOptions) => void } {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast needs a ToastProvider above it (the Studio shell has one).");
  return { toast: show };
}
