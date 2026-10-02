import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { ShareMessage } from "@/components/share/ShareMessage";
import { ShareSaved } from "@/components/share/ShareSaved";
import { ShareSheet } from "@/components/share/ShareSheet";
import type { SharedItemView, StudioProjectRef } from "@/lib/data/studio";
import { COLORS, studioProjects } from "@/lib/mock";
import { SHARE_ERROR_TEXT } from "@/lib/share";
import type { PaletteColor } from "@/lib/types";
import { CUTOUT_DRESS, TEST_PHOTO, TEST_STRIPES } from "../_sections/demo-pictures";
import { isSharePageState, type SharePageState } from "../_sections/share-states";

// The share page (src/app/share-target/page.tsx) in each state, with demo items, for the
// frames on /dev/components. A development page: it 404s in production builds unless
// NOTCH_DEV_PAGES=1.
//
// The items have demo ids that are in no store, and none needs its colors read, so opening
// a state writes nothing. Done still runs ShareSaved's real steps: filing to a project or
// Someday, or changing the note, is refused with the action's sentence; "Swatchbook only"
// leaves for the Swatchbook, as the share page does.

export const metadata: Metadata = {
  title: "Share page states",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#17181f",
};

const MONSOON_PRINT: PaletteColor[] = [COLORS.madderRed, COLORS.rawKhadi, COLORS.indigo, COLORS.charcoal];

function shared(fields: Partial<SharedItemView> & Pick<SharedItemView, "id" | "kind">): SharedItemView {
  return {
    title: null,
    note: null,
    altText: null,
    source: "share_sheet",
    caption: "Shared from your phone",
    savedFrom: "Saved from your phone",
    sourceHref: null,
    site: null,
    imageSrc: null,
    color: COLORS.madderRed.hex,
    palette: [],
    needsPalette: false,
    width: 800,
    height: 1000,
    tags: [],
    projectIds: [],
    ...fields,
  };
}

const PROJECTS: StudioProjectRef[] = studioProjects.map((project) => ({
  id: project.id,
  title: project.title,
  color: project.color,
  palette: project.palette,
  href: `/studio/workbench/${project.id}`,
}));

const PICTURE = shared({
  id: "demo-share-cutout",
  kind: "image",
  title: "Ajrak dress, cut out",
  source: "pinterest",
  site: "Pinterest",
  imageSrc: CUTOUT_DRESS,
  palette: MONSOON_PRINT,
});

const SAVED_LINE = "Saved to your Swatchbook.";

function SharePageDemo({ state }: { state: SharePageState }) {
  switch (state) {
    case "picture":
      return (
        <ShareSheet title="Save to Notch" description={SAVED_LINE}>
          <ShareSaved items={[PICTURE]} projects={PROJECTS} refused={0} capped={0} notice={null} />
        </ShareSheet>
      );
    case "link":
      return (
        <ShareSheet title="Save to Notch" description={SAVED_LINE}>
          <ShareSaved
            items={[shared({ id: "demo-share-link", kind: "link", source: "instagram", site: "Instagram" })]}
            projects={PROJECTS}
            refused={0}
            capped={0}
            notice="instagram_hidden"
          />
        </ShareSheet>
      );
    case "pictures":
      return (
        <ShareSheet title="Save to Notch" description="3 pictures saved to your Swatchbook.">
          <ShareSaved
            items={[
              PICTURE,
              shared({
                id: "demo-share-photo",
                kind: "image",
                imageSrc: TEST_PHOTO,
                palette: [COLORS.sand, COLORS.madderRed, COLORS.laterite],
              }),
              shared({
                id: "demo-share-stripes",
                kind: "image",
                imageSrc: TEST_STRIPES,
                palette: [COLORS.denim, COLORS.unbleached, COLORS.fadedDenim, COLORS.rustThread],
              }),
            ]}
            projects={PROJECTS}
            refused={1}
            capped={0}
            notice={null}
          />
        </ShareSheet>
      );
    case "note":
      return (
        <ShareSheet title="Save to Notch" description={SAVED_LINE}>
          <ShareSaved
            items={[
              shared({
                id: "demo-share-note",
                kind: "note",
                note: "Khadi at a 60s count feels like paper. Ask the weaver about the yoke.",
              }),
            ]}
            projects={PROJECTS}
            refused={0}
            capped={0}
            notice={null}
          />
        </ShareSheet>
      );
    case "error":
      return (
        <ShareSheet title="Nothing saved">
          <ShareMessage>{SHARE_ERROR_TEXT.type}</ShareMessage>
        </ShareSheet>
      );
    case "welcome":
      return (
        <ShareSheet title="Save to Notch">
          <ShareMessage>
            Install Notch from Chrome&rsquo;s menu, then share pictures and links to it from any app on your phone. They
            land in your Swatchbook.
          </ShareMessage>
        </ShareSheet>
      );
  }
}

export default async function SharePageStates({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }
  const { state } = await searchParams;
  return <SharePageDemo state={isSharePageState(state) ? state : "picture"} />;
}
