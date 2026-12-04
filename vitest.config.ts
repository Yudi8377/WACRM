import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "node",
    exclude: ["node_modules/**", "apps/**"],
    // PGlite migration tests replay 7+ SQL migrations; allow headroom under parallel load.
    testTimeout: 60000,
  },
});
