import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

// The Studio title template in studio/layout.tsx only reaches child segments, so this page
// spells out its full title.
export const metadata: Metadata = { title: { absolute: "Today | Notch Studio" } };

export default function TodayPage() {
  return (
    <PlaceholderPage
      title="Today"
      summary="Your projects on the workbench, what you saved lately, one insight from Front Row and what is coming up."
      milestone="M3"
      mockup="Studio.dc.html"
    />
  );
}
