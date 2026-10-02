import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A second dev server (one per student, side by side) needs its own build folder: Next
  // locks .next/dev to one server. NOTCH_DIST_DIR=.next-fashion for that one.
  distDir: process.env.NOTCH_DIST_DIR || ".next",
  // Pin the project root. Without it Turbopack notices a stray lockfile in the home
  // directory and warns on every build.
  turbopack: {
    root: path.join(__dirname),
  },
  // The development badge sits in a bottom corner, over the Studio sidebar's avatar or the
  // capture button. Build errors still open the error overlay.
  devIndicators: false,
  experimental: {
    // Turbopack's on-disk caches (.next/dev/cache, .next/cache) grow by gigabytes on this
    // machine, whose disk is nearly full; compiling without them is slower but safe.
    turbopackFileSystemCacheForDev: false,
    turbopackFileSystemCacheForBuild: false,
    serverActions: {
      // One phone photo per upload action (src/app/studio/actions.ts, uploadImage): images
      // up to 15 MB plus the form's other fields. The default is 1 MB.
      bodySizeLimit: "16mb",
    },
  },
};

export default nextConfig;
