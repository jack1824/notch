import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "3D motion ads" };

export default function MotionAdPage() {
  return (
    <PlaceholderPage
      title="3D motion ads"
      summary="One garment photo becomes a moving 3D ad for Reels, made entirely in the browser."
      milestone="M3"
      mockup="MotionAd.dc.html"
    />
  );
}
