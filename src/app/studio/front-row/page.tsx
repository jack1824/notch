import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Front Row" };

export default function FrontRowPage() {
  return (
    <PlaceholderPage
      title="Front Row"
      summary="Who looked at your portfolio, what caught their eye, and one thing to do next."
      milestone="M3"
      mockup="FrontRow.dc.html"
    />
  );
}
