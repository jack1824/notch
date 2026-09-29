import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { COMING_SOON } from "@/lib/studio-nav";

// The Reel generator, a tool that is not built yet (docs/SCREENS.md §3): it says what it
// will do and leads back to Today.

export const metadata: Metadata = { title: COMING_SOON.reels.title };

export default function ReelGeneratorPage() {
  return <ComingSoon title={COMING_SOON.reels.title} description={COMING_SOON.reels.description} />;
}
