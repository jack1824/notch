import type { MetadataRoute } from "next";
import { IMAGE_TYPES } from "./files";

// The installable app (docs/BUILD_PLAN.md, M5): the web app manifest Chrome reads to install
// Notch and to list it in Android's share sheet. Served from src/app/app.webmanifest/route.ts
// and linked (metadata.manifest) only where students work, the Studio and the share page:
// public portfolios and the landing page never offer to install. No service worker: Chrome
// installs without one, and a share is a plain POST to SHARE_ACTION that the server answers.

/** Where the manifest is served (metadata.manifest). */
export const MANIFEST_HREF = "/app.webmanifest";
/** Where a share is posted (src/app/share-target/receive/route.ts). */
export const SHARE_ACTION = "/share-target/receive";
/** The form field shared pictures arrive in, one per file. */
export const SHARE_FILE_FIELD = "images";
/** The share fields: Android sends `text` and `title` (a link arrives in `text`); desktop may send `url`. */
export const SHARE_TEXT_FIELDS = { title: "title", text: "text", url: "url" } as const;

/** Mirrors --paper and --indigo in src/styles/tokens.css (pwa.test.ts checks they match). */
export const PWA_COLORS = { paper: "#eff0eb", indigo: "#2e3a87" } as const;

/** The app icons (src/app/app-icon/[file]/route.tsx draws them): two "any", one maskable. */
export const APP_ICONS = [
  { file: "any-192.png", size: 192, purpose: "any" },
  { file: "any-512.png", size: 512, purpose: "any" },
  { file: "maskable-512.png", size: 512, purpose: "maskable" },
] as const;

/** Every image type the Studio stores, as MIME types and file extensions (Android filters shared files by either). */
function acceptedImages(): string[] {
  const extensions = new Set(
    Object.values(IMAGE_TYPES).flatMap((extension) => (extension === "jpg" ? [".jpg", ".jpeg"] : [`.${extension}`])),
  );
  // image/* so Notch is offered for every picture; the server refuses what it cannot keep (HEIC) and says so.
  return ["image/*", ...Object.keys(IMAGE_TYPES), ...extensions];
}

export function notchManifest(): MetadataRoute.Manifest {
  return {
    id: "/studio",
    name: "Notch",
    short_name: "Notch",
    description: "Collect references, build your projects and publish your portfolio.",
    lang: "en",
    dir: "ltr",
    start_url: "/studio",
    scope: "/",
    display: "standalone",
    background_color: PWA_COLORS.paper,
    theme_color: PWA_COLORS.paper,
    icons: APP_ICONS.map((icon) => ({
      src: `/app-icon/${icon.file}`,
      sizes: `${icon.size}x${icon.size}`,
      type: "image/png",
      purpose: icon.purpose,
    })),
    share_target: {
      action: SHARE_ACTION,
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        ...SHARE_TEXT_FIELDS,
        files: [{ name: SHARE_FILE_FIELD, accept: acceptedImages() }],
      },
    },
  };
}
