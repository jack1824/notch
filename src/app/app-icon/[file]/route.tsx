import { ImageResponse } from "next/og";
import { APP_ICONS, PWA_COLORS } from "@/lib/pwa";

// The installed app's icons (src/lib/pwa.ts, APP_ICONS): the notch mark from src/app/icon.svg
// (the favicon) in indigo on the paper ground, the same paper as the manifest's background, so
// Android's launch screen and the icon read as one piece. Drawn with ImageResponse at build
// time, no image files to keep in step.
//
// "any" icons fill their square; launchers that mask them get the mark well inside. The
// maskable icon keeps the mark inside the 80% safe circle a launcher may crop to (circle,
// squircle, teardrop): its corners sit at about 70% of that circle's radius.

type IconFile = (typeof APP_ICONS)[number]["file"];

/** The mark's box as a share of the icon's side. */
const MARK_SHARE: Record<(typeof APP_ICONS)[number]["purpose"], number> = { any: 0.58, maskable: 0.46 };

/** The notch mark (src/app/icon.svg): a downward triangle in an 18-unit box. */
const MARK_PATH = "M1 2 L17 2 L9 16 Z";
/**
 * A downward triangle centered by its box looks high: most of its weight is at the top edge.
 * Moving it down by an eighteenth of the box (a third of the way from the box's center to the
 * centroid) centers it to the eye.
 */
const OPTICAL_DROP = 1 / 18;

export const dynamicParams = false;

export function generateStaticParams(): { file: IconFile }[] {
  return APP_ICONS.map((icon) => ({ file: icon.file }));
}

export async function GET(_request: Request, ctx: RouteContext<"/app-icon/[file]">) {
  const { file } = await ctx.params;
  const icon = APP_ICONS.find((candidate) => candidate.file === file);
  if (!icon) return new Response("Not found", { status: 404 });

  const mark = Math.round(icon.size * MARK_SHARE[icon.purpose]);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: PWA_COLORS.paper,
      }}
    >
      <svg
        width={mark}
        height={mark}
        viewBox="0 0 18 18"
        style={{ position: "relative", top: Math.round(mark * OPTICAL_DROP) }}
      >
        <path d={MARK_PATH} fill={PWA_COLORS.indigo} />
      </svg>
    </div>,
    { width: icon.size, height: icon.size },
  );
}
