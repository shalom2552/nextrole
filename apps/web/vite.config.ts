import tailwindcss from "@tailwindcss/vite";
import { minimal2023Preset } from "@vite-pwa/assets-generator/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const appName = "NextRole";
const appBackground = "#18191c";
const iconBackground = "#0a0a0a";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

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
    headers: {
      "Content-Security-Policy": "frame-ancestors 'none'",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    },
  };
}

function pwa() {
  const fullBleed = { padding: 0, resizeOptions: { background: iconBackground } };
  return VitePWA({
    strategies: "injectManifest",
    srcDir: "src",
    filename: "sw.ts",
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
      injectThemeColor: false,
      preset: {
        ...minimal2023Preset,
        maskable: { ...minimal2023Preset.maskable, ...fullBleed },
        apple: { ...minimal2023Preset.apple, ...fullBleed },
      },
    },
    injectManifest: {
      globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
    },
    devOptions: { enabled: true, type: "module" },
  });
}

const libraryChunks = [
  { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 7 },
  { name: "tanstack", test: /node_modules[\\/](@tanstack[\\/](?!react-table|table-core)|use-sync-external-store)/, priority: 6 },
  { name: "table", test: /node_modules[\\/]@tanstack[\\/](react-table|table-core)[\\/]/, priority: 5 },
  { name: "radix", test: /node_modules[\\/](@radix-ui|radix-ui)[\\/]/, priority: 4 },
  { name: "editor", test: /node_modules[\\/](@tiptap[\\/](?!markdown[\\/])[^\\/]+|prosemirror-[^\\/]+|linkifyjs|orderedmap|rope-sequence|w3c-keyname|markdown-it)[\\/]/, priority: 3 },
  { name: "markdown", test: /node_modules[\\/](@tiptap[\\/]markdown|marked)[\\/]/, priority: 2 },
  { name: "drag", test: /node_modules[\\/]@dnd-kit[\\/]/, priority: 2 },
  { name: "libs", test: /node_modules[\\/]/, priority: 1 },
];

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), tailwindcss(), pwa()],
  resolve: {
    tsconfigPaths: true,
    alias: [{ find: /^cn$/, replacement: fileURLToPath(new URL("./src/lib/utils.ts", import.meta.url)) }],
  },
  build: { rolldownOptions: { output: { codeSplitting: { groups: libraryChunks } } } },
  server: command === "build" || mode === "test" ? {} : devServer(),
  test: {
    isolate: false,
    testTimeout: 15000,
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
