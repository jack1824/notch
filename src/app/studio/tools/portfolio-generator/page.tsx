import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Portfolio generator" };

export default function PortfolioGeneratorPage() {
  return (
    <PlaceholderPage
      title="Portfolio generator"
      summary="Turn a project into an editorial portfolio page or a PDF, with one of eight templates."
      milestone="M3"
      mockup="Generator.dc.html"
    />
  );
}
