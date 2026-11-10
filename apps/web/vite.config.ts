import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: requireEnv("HOST"),
    port: Number(requireEnv("PORT")),
    strictPort: true,
    proxy: { "/api": requireEnv("API_PROXY_TARGET") },
  },
});
