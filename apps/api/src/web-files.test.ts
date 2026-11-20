import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { copy } from "@nextrole/shared";
import Fastify from "fastify";
import { afterAll, beforeAll, expect, test } from "vitest";
import { compress } from "./compress.js";
import { answerErrors } from "./errors.js";
import { serveWebFiles } from "./web-files.js";

const page = `<!doctype html><title>NextRole</title>${"<p>shell</p>".repeat(200)}`;
const script = `console.log("app");\n`.repeat(200);
const font = Buffer.alloc(4096, 7);
const app = Fastify();
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "web-files-"));
  await mkdir(join(dir, "assets"));
  await writeFile(join(dir, "index.html"), page);
  await writeFile(join(dir, "sw.js"), "self.skipWaiting();");
  await writeFile(join(dir, "manifest.webmanifest"), "{}");
  await writeFile(join(dir, "assets", "index-abc123.js"), script);
  await writeFile(join(dir, "assets", "inter-abc123.woff2"), font);
  await writeFile(join(dir, "..", "web-files-secret.txt"), "secret");
  answerErrors(app);
  compress(app);
  serveWebFiles(app, dir);
  app.get("/api/known", async () => ({ ok: true }));
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await rm(dir, { recursive: true });
  await rm(join(dir, "..", "web-files-secret.txt"));
});

const get = (url: string, headers: Record<string, string> = {}) => app.inject({ method: "GET", url, headers });

test("hashed files are cached for a year; the page, the service worker and the manifest are asked for each time", async () => {
  const asset = await get("/assets/index-abc123.js");
  expect(asset.statusCode).toBe(200);
  expect(asset.headers["content-type"]).toMatch(/^text\/javascript/);
  expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  expect(asset.body).toBe(script);

  for (const url of ["/", "/sw.js", "/manifest.webmanifest"]) {
    expect((await get(url)).headers["cache-control"]).toBe("no-cache");
  }
  expect((await get("/manifest.webmanifest")).headers["content-type"]).toMatch(/^application\/manifest\+json/);
});

test("a path the browser's router owns answers the page", async () => {
  for (const url of ["/", "/applications", "/contacts/0b5c3f4e-1d2a-4c1e-9f00-000000000000?tab=notes"]) {
    const response = await get(url);
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toMatch(/^text\/html/);
    expect(response.headers["cache-control"]).toBe("no-cache");
    expect(response.body).toBe(page);
  }
});

test("an unknown api path and a missing hashed file answer the api's 404, not the page", async () => {
  for (const url of ["/api", "/api/nothing", "/assets/gone-123.js"]) {
    const response = await get(url);
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ message: copy.common.notFoundError });
  }
  expect((await get("/api/known")).json()).toEqual({ ok: true });
});

test("a path out of the built folder is refused", async () => {
  for (const url of ["/../web-files-secret.txt", "/%2e%2e/web-files-secret.txt", "/assets/%2e%2e%2f%2e%2e%2fweb-files-secret.txt", "/a%00b"]) {
    const response = await get(url);
    expect(response.body).not.toContain("secret");
  }
});

test("text goes compressed when asked; a font goes plain", async () => {
  const asset = await get("/assets/index-abc123.js", { "accept-encoding": "br" });
  expect(asset.headers["content-encoding"]).toBe("br");
  expect(brotliDecompressSync(asset.rawPayload).toString()).toBe(script);
  expect((await get("/", { "accept-encoding": "br" })).headers["content-encoding"]).toBe("br");

  const woff = await get("/assets/inter-abc123.woff2", { "accept-encoding": "br" });
  expect(woff.headers["content-encoding"]).toBeUndefined();
  expect(woff.headers["content-type"]).toBe("font/woff2");
  expect(woff.rawPayload.equals(font)).toBe(true);
});
