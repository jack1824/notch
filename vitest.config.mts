import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests for pure helpers (src/lib). Components are checked in the browser via
// /dev/components.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // The data layers import the store, which is marked server-only; tests are the server.
      "server-only": path.resolve(import.meta.dirname, "node_modules/next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
