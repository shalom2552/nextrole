import tailwindcss from "@tailwindcss/vite";
import { minimal2023Preset } from "@vite-pwa/assets-generator/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const appName = "NextRole";
const appBackground = "#0a0a0a";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// The object form, unlike Vite's string shorthand, keeps the browser's Host: the api compares a write's Origin with it
// when the browser sends no fetch metadata (an older Safari, a page not served over HTTPS).
export function apiProxy(target: string) {
  return { "/api": { target } };
}

function devServer() {
  return {
    host: requireEnv("HOST"),
    port: Number(requireEnv("PORT")),
    strictPort: true,
    allowedHosts: requireEnv("ALLOWED_HOSTS").split(","),
    proxy: apiProxy(requireEnv("API_PROXY_TARGET")),
    // No other site may frame the app (a click under a decoy) or learn its address from a link the user follows.
    headers: {
      "Content-Security-Policy": "frame-ancestors 'none'",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    },
  };
}

function pwa() {
  const fullBleed = { padding: 0, resizeOptions: { background: appBackground } };
  return VitePWA({
    registerType: "autoUpdate",
    manifest: {
      name: appName,
      short_name: appName,
      start_url: "/",
      display: "standalone",
      theme_color: appBackground,
      background_color: appBackground,
    },
    pwaAssets: {
      image: "public/icon.svg",
      preset: {
        ...minimal2023Preset,
        maskable: { ...minimal2023Preset.maskable, ...fullBleed },
        apple: { ...minimal2023Preset.apple, ...fullBleed },
      },
    },
    workbox: {
      navigateFallbackDenylist: [/^\/api\//],
    },
    devOptions: { enabled: true },
  });
}

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), tailwindcss(), pwa()],
  resolve: {
    tsconfigPaths: true,
    // Generated shadcn pieces import the bare `cn`; this gives them the app's merger, which knows the tokens.
    alias: [{ find: /^cn$/, replacement: fileURLToPath(new URL("./src/lib/utils.ts", import.meta.url)) }],
  },
  // One chunk on purpose: the service worker caches the whole app. The speed harness tracks its size.
  build: { chunkSizeWarningLimit: 2000 },
  server: command === "build" || mode === "test" ? {} : devServer(),
  test: {
    projects: [
      {
        extends: true,
        test: { name: "dom", include: ["src/**/*.test.{ts,tsx}"], environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
      },
      {
        extends: true,
        test: { name: "node", include: ["*.test.ts"], environment: "node" },
      },
    ],
  },
}));
