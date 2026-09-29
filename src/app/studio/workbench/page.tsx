import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Workbench" };

export default function WorkbenchPage() {
  return (
    <PlaceholderPage
      title="Workbench"
      summary="Your projects. Each one moves through seven stages, from brief to final looks."
      milestone="M3"
      mockup="Workbench.dc.html"
    />
  );
}
