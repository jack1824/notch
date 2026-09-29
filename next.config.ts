import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the project root. Without it Turbopack notices a stray lockfile in the home
  // directory and warns on every build.
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
