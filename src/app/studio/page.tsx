import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Today" };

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
