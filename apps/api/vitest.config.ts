import { readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

const tests = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".test.ts"));
// Replaying migrations takes longer with every migration, so any file that does gets the long limit without its author asking.
const replaysMigrations = tests.filter((file) => readFileSync(`src/${file}`, "utf8").includes("migratedBefore"));

export default defineConfig({
  test: {
    projects: [
      { test: { name: "api", include: ["src/**/*.test.ts"], exclude: replaysMigrations.map((file) => `src/${file}`) } },
      {
        test: {
          name: "api-migrations",
          include: replaysMigrations.map((file) => `src/${file}`),
          testTimeout: 120_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
