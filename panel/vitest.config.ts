import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests may read the committed bundles (custom_components/…/frontend).
  server: { fs: { allow: [".."] } },
  test: {
    environment: "happy-dom",
    include: ["test/**/*.test.ts"],
  },
});
