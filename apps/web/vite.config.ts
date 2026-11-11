import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function devServer() {
  return {
    host: requireEnv("HOST"),
    port: Number(requireEnv("PORT")),
    strictPort: true,
    allowedHosts: requireEnv("ALLOWED_HOSTS").split(","),
    proxy: { "/api": requireEnv("API_PROXY_TARGET") },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    tsconfigPaths: true,
  },
  server: mode === "test" ? {} : devServer(),
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
}));
