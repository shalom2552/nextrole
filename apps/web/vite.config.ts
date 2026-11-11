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
    allowedHosts: [requireEnv("ALLOWED_HOST_SUFFIX")],
    proxy: { "/api": requireEnv("API_PROXY_TARGET") },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: mode === "test" ? {} : devServer(),
  test: {
    environment: "jsdom",
  },
}));
