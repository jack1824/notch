import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests for pure helpers (src/lib). Components are checked in the browser via
// /dev/components.
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
