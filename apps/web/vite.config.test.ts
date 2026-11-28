import { readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { apiProxy } from "./vite.config";

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface Manifest {
  name: string;
  short_name: string;
  start_url: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: ManifestIcon[];
}

let server: ViteDevServer;
let baseUrl: string;

beforeAll(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL("./vite.config.ts", import.meta.url)),
    root: fileURLToPath(new URL(".", import.meta.url)),
    mode: "test",
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") throw new Error("dev server has no port");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await server.close();
});

async function fetchManifest(): Promise<{ url: URL; manifest: Manifest }> {
  const html = await (await fetch(`${baseUrl}/`)).text();
  const href = html.match(/<link[^>]*rel="manifest"[^>]*href="([^"]+)"/)?.[1];
  if (!href) throw new Error("index.html has no manifest link");
  const url = new URL(href, `${baseUrl}/`);
  const response = await fetch(url);
  expect(response.ok).toBe(true);
  return { url, manifest: (await response.json()) as Manifest };
}

function pngSize(bytes: Uint8Array): string {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  expect([...bytes.subarray(0, 8)]).toEqual(signature);
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  return `${view.getUint32(16)}x${view.getUint32(20)}`;
}

test("index.html links a manifest that opens the app standalone", async () => {
  const { manifest } = await fetchManifest();

  expect(manifest.name).toBe("NextRole");
  expect(manifest.short_name).toBe("NextRole");
  expect(manifest.start_url).toBe("/");
  expect(manifest.display).toBe("standalone");
});

test("manifest has the icons Android needs to install", async () => {
  const { manifest } = await fetchManifest();
  const sizes = manifest.icons.map((icon) => icon.sizes);

  expect(sizes).toContain("192x192");
  expect(sizes).toContain("512x512");
  expect(manifest.icons.some((icon) => icon.purpose?.split(" ").includes("maskable"))).toBe(true);
});

test("every manifest icon is served as a PNG of its declared size", async () => {
  const { url, manifest } = await fetchManifest();

  for (const icon of manifest.icons) {
    const response = await fetch(new URL(icon.src, url));
    expect(response.ok, icon.src).toBe(true);
    expect(icon.type).toBe("image/png");
    expect(pngSize(new Uint8Array(await response.arrayBuffer())), icon.src).toBe(icon.sizes);
  }
});

test("the page has one status bar color, the one the theme sets, and the theme boot script is served", async () => {
  const html = await (await fetch(`${baseUrl}/`)).text();
  const themeColors = html.match(/<meta[^>]*name="theme-color"[^>]*>/g) ?? [];

  expect(themeColors).toHaveLength(1);
  expect(themeColors[0]).toContain("data-light=");
  expect((await fetch(`${baseUrl}/theme.js`)).ok).toBe(true);
});

const stylesheet = readFileSync(new URL("./src/index.css", import.meta.url), "utf8");
const pageColor = (selector: string) => stylesheet.match(new RegExp(`\\n${selector} \\{\\n\\s*--background: (#[0-9a-f]{6});`))?.[1];

test("the status bar takes each theme's page color, and the installed app the dark one, the default", async () => {
  const dark = pageColor("\\.dark");
  const light = pageColor(":root");
  expect(dark).toMatch(/^#/);
  expect(light).toMatch(/^#/);

  const html = await (await fetch(`${baseUrl}/`)).text();
  const bar = html.match(/<meta[^>]*name="theme-color"[^>]*>/)?.[0];
  expect(bar).toContain(`content="${dark}"`);
  expect(bar).toContain(`data-dark="${dark}"`);
  expect(bar).toContain(`data-light="${light}"`);

  const { manifest } = await fetchManifest();
  expect(manifest.theme_color).toBe(dark);
  expect(manifest.background_color).toBe(dark);
});

test("the api proxy passes the browser's Host through, so the api can match a write's Origin to it", async () => {
  const api = createHttpServer((request, response) => response.end(request.headers.host));
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  const proxied = await createServer({
    configFile: false,
    root: fileURLToPath(new URL(".", import.meta.url)),
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, hmr: false, proxy: apiProxy(`http://127.0.0.1:${(api.address() as AddressInfo).port}`) },
  });
  await proxied.listen();
  try {
    const address = proxied.httpServer?.address();
    if (!address || typeof address === "string") throw new Error("dev server has no port");
    const host = `127.0.0.1:${address.port}`;
    expect(await (await fetch(`http://${host}/api/health`)).text()).toBe(host);
  } finally {
    await proxied.close();
    api.close();
  }
});
