import { notchManifest } from "@/lib/pwa";

// The web app manifest (docs/BUILD_PLAN.md, M5): what Chrome reads to install Notch and to
// list it in Android's share sheet. Built by notchManifest() in src/lib/pwa.ts and linked
// (metadata.manifest) only from the Studio layout and the share page, never from a public
// portfolio or the landing page. A route handler rather than app/manifest.ts, because Next
// links that file convention from every page. Static: it changes only with the code.

export const dynamic = "force-static";

export function GET() {
  return Response.json(notchManifest(), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
  });
}
