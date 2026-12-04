import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { globalSetup: ["./src/db/test-template.ts"], isolate: false, testTimeout: 30_000 },
});
