import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";

export const metadata: Metadata = { title: "Save to Notch" };

export default function ShareTargetPage() {
  return (
    <PlaceholderPage
      title="Save to Notch"
      summary="What opens when you share an image from Instagram or your gallery: pick where it goes and save it in one tap."
      milestone="M5"
      mockup="MobileCapture.dc.html"
    />
  );
}
