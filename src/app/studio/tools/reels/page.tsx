import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { COMING_SOON } from "@/lib/studio-nav";

// The Reel generator, a tool that is not built yet (docs/SCREENS.md §3): it says what it
// will do and leads back to Today. Out of the sidebar since v2; the command menu and the
// motion ad tool's "Reel from lookbook" lead here.

export const metadata: Metadata = { title: COMING_SOON.reels.title };

export default function ReelGeneratorPage() {
  const { title, description, tool } = COMING_SOON.reels;
  return <ComingSoon title={title} description={description} tool={tool} />;
}
