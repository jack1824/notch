import type { Metadata } from "next";
import { BottomTabBar } from "@/components/studio/BottomTabBar";
import { CaptureButton } from "@/components/studio/CaptureButton";
import { CaptureSheet } from "@/components/studio/CaptureSheet";
import { CommandMenu } from "@/components/studio/CommandMenu";
import { SignInNotice } from "@/components/studio/nav/SignInNotice";
import { MobileTopBar } from "@/components/studio/MobileTopBar";
import { Sidebar } from "@/components/studio/Sidebar";
import { StudioAccentProvider } from "@/components/studio/StudioAccent";
import { StudioDnd } from "@/components/studio/StudioDnd";
import { StudioUIProvider } from "@/components/studio/StudioUI";
import { RememberOwner } from "@/components/studio/today/RememberOwner";
import { ToastProvider } from "@/components/ui/Toast";
import { signedInUsername } from "@/lib/data/persona";
import { getStudioShell } from "@/lib/data/studio";
import { MANIFEST_HREF } from "@/lib/pwa";

// The Studio shell (docs/SCREENS.md §3, StudioNav.dc.html): the 248px sidebar and the page
// from lg up; below lg a top bar, the page and a bottom tab bar. On every page: the floating
// capture button (not in the tools), the command menu (Ctrl K / Cmd K) and the capture sheet.
// The providers hold what the Studio shares across pages: the two overlays' open state,
// toasts, the accent that follows the active project, and drag and drop from the Swatchbook
// to the sidebar's projects. The layout stays mounted while the student moves between Studio
// pages, so all of that carries over.
//
// Pages render only their own content (no <main>, one h1 each) with their own padding.
// Below lg, <main> is padded at the bottom so the tab bar and the capture button above it
// never cover the end of a page. Login protection arrives in M4 through src/proxy.ts; until
// then the Studio runs open, as the development persona chosen on /dev, on the local store. A
// browser nobody has signed in on sees the default student read only (src/lib/data/persona.ts),
// and SignInNotice says so: in the sidebar from lg up, at the top of the page below lg.
//
// The Studio links the web app manifest (src/lib/pwa.ts), so Chrome offers to install Notch
// where students work, and the installed app shows in Android's share sheet. Public pages
// never link it.

export const metadata: Metadata = {
  title: {
    default: "Studio",
    template: "%s | Notch Studio",
  },
  manifest: MANIFEST_HREF,
};

export default async function StudioLayout({ children }: LayoutProps<"/studio">) {
  const [shell, signedIn] = await Promise.all([getStudioShell(), signedInUsername()]);

  return (
    <StudioUIProvider>
      <ToastProvider>
        <StudioAccentProvider projects={shell.projects} className="min-h-dvh bg-paper">
          {/* On every Studio page, so the student's own portfolio visits are never counted (VisitBeacon). */}
          <RememberOwner username={shell.user.username} />
          <StudioDnd>
            <div className="relative lg:flex">
              {/* Visually hidden until focused, then an ink pill in the top left corner. */}
              <a
                href="#main"
                className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:inline-flex focus:h-11 focus:items-center focus:rounded-full focus:bg-ink focus:px-5 focus:text-15 focus:font-medium focus:whitespace-nowrap focus:text-on-ink"
              >
                Skip to content
              </a>
              <Sidebar user={shell.user} projects={shell.projects} readOnly={!signedIn} />
              <MobileTopBar user={shell.user} />
              <main
                id="main"
                tabIndex={-1}
                className="min-w-0 flex-1 pb-[calc(152px+env(safe-area-inset-bottom))] -outline-offset-2 lg:pb-0"
              >
                {signedIn ? null : <SignInNotice user={shell.user} placement="strip" className="lg:hidden" />}
                {children}
              </main>
              <BottomTabBar user={shell.user} />
              <CaptureButton />
            </div>
            <CommandMenu projects={shell.projects} user={shell.user} />
            <CaptureSheet projects={shell.projects} />
          </StudioDnd>
        </StudioAccentProvider>
      </ToastProvider>
    </StudioUIProvider>
  );
}
