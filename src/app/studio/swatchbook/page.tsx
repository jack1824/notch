import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Swatchbook" };

export default function SwatchbookPage() {
  return (
    <PlaceholderPage
      title="Swatchbook"
      summary="Everything you save, as a grid or laid out on the cutting table, filtered by color."
      milestone="M3"
      mockup="Swatchbook.dc.html"
    />
  );
}
