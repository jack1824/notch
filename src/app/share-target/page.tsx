import type { Metadata, Viewport } from "next";
import { ShareMessage } from "@/components/share/ShareMessage";
import { ShareSaved } from "@/components/share/ShareSaved";
import { ShareSheet } from "@/components/share/ShareSheet";
import { getShareView, type SharedItemView } from "@/lib/data/studio";
import { MANIFEST_HREF } from "@/lib/pwa";
import { LINK_PROBLEM_TEXT, type LinkProblem } from "@/lib/saving";
import { readShareQuery, SHARE_ERROR_TEXT } from "@/lib/share";

// Save to Notch (docs/SCREENS.md §11, MobileCapture.dc.html): the page a share opens on.
// Android's share sheet posts the share to /share-target/receive, which saves it and sends
// the student here: ?item=<id> for each item saved (and refused=<n>, capped=<n>,
// notice=<problem>), or
// ?error=<code> when nothing was. Opened on its own, the page says what it is for.
//
// Outside the Studio shell (no sidebar, no capture button), on the night the sheet sits on,
// so the status bar matches it. It links the manifest, as the Studio does: an installed app
// opens its share target inside its own scope.

export const metadata: Metadata = {
  title: { absolute: "Save to Notch" },
  manifest: MANIFEST_HREF,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  // The night token (src/styles/tokens.css), behind the sheet.
  themeColor: "#17181f",
};

/** The line under the heading: the share is in the Swatchbook already. */
function savedLine(items: SharedItemView[]): string {
  const pictures = items.filter((item) => item.kind === "image").length;
  return items.length > 1 && pictures === items.length
    ? `${pictures} pictures saved to your Swatchbook.`
    : "Saved to your Swatchbook.";
}

function noticeOf(value: string | string[] | undefined): LinkProblem | null {
  const notice = [value ?? []].flat()[0];
  return notice && Object.hasOwn(LINK_PROBLEM_TEXT, notice) ? (notice as LinkProblem) : null;
}

/** How many of the refused pictures went past the limit of one share; never more than were refused. */
function cappedOf(value: string | string[] | undefined, refused: number): number {
  const capped = Number([value ?? []].flat()[0]);
  return Number.isInteger(capped) && capped > 0 ? Math.min(capped, refused) : 0;
}

export default async function ShareTargetPage({ searchParams }: PageProps<"/share-target">) {
  const params = await searchParams;
  const outcome = readShareQuery(params);

  if (outcome.items.length > 0) {
    const view = await getShareView(outcome.items);
    if (view.items.length === 0) {
      return (
        <ShareSheet title="Save to Notch">
          <ShareMessage>That share is not in your Swatchbook.</ShareMessage>
        </ShareSheet>
      );
    }
    return (
      <ShareSheet title="Save to Notch" description={savedLine(view.items)}>
        <ShareSaved
          key={view.items.map((item) => item.id).join(" ")}
          items={view.items}
          projects={view.projects}
          refused={outcome.refused}
          capped={cappedOf(params.capped, outcome.refused)}
          notice={noticeOf(params.notice)}
        />
      </ShareSheet>
    );
  }

  if (outcome.error) {
    return (
      <ShareSheet title="Nothing saved">
        <ShareMessage>{SHARE_ERROR_TEXT[outcome.error]}</ShareMessage>
      </ShareSheet>
    );
  }

  return (
    <ShareSheet title="Save to Notch">
      <ShareMessage>
        Install Notch from Chrome&rsquo;s menu, then share pictures and links to it from any app on your phone. They
        land in your Swatchbook.
      </ShareMessage>
    </ShareSheet>
  );
}
