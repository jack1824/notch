import type { Metadata } from "next";

// The Studio shell (sidebar, command bar, capture button) arrives in M3. Login protection
// arrives in M4 through src/proxy.ts; until then the Studio runs open on mock data.

export const metadata: Metadata = {
  title: {
    default: "Studio",
    template: "%s | Notch Studio",
  },
};

export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  return children;
}
