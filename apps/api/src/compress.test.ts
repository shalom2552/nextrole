import { brotliDecompressSync, gunzipSync } from "node:zlib";
import Fastify from "fastify";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { compress } from "./compress.js";

const large = { text: "a list long enough to be worth compressing ".repeat(100) };
const app = Fastify();

beforeAll(async () => {
  compress(app);
  app.get("/large", async () => large);
  app.get("/small", async () => ({ ok: true }));
  await app.ready();
});

afterAll(() => app.close());

const get = (url: string, encoding?: string) => app.inject({ method: "GET", url, headers: encoding === undefined ? {} : { "accept-encoding": encoding } });

test("a large answer goes as brotli when the browser takes it, else gzip, and reads back the same", async () => {
  const brotli = await get("/large", "gzip, deflate, br, zstd");
  expect(brotli.headers["content-encoding"]).toBe("br");
  expect(JSON.parse(brotliDecompressSync(brotli.rawPayload).toString())).toEqual(large);

  const gzip = await get("/large", "gzip, deflate");
  expect(gzip.headers["content-encoding"]).toBe("gzip");
  expect(JSON.parse(gunzipSync(gzip.rawPayload).toString())).toEqual(large);
  expect(gzip.rawPayload.length).toBeLessThan(JSON.stringify(large).length / 10);
});

test("a large answer says it varies by Accept-Encoding, and goes plain to a client that takes no encoding we have", async () => {
  for (const encoding of [undefined, "deflate", "br;q=0, gzip;q=0"]) {
    const response = await get("/large", encoding);
    expect(response.headers["content-encoding"]).toBeUndefined();
    expect(response.headers.vary).toMatch(/accept-encoding/i);
    expect(response.json()).toEqual(large);
  }
});

test("a small answer goes plain", async () => {
  const response = await get("/small", "gzip, br");
  expect(response.headers["content-encoding"]).toBeUndefined();
  expect(response.json()).toEqual({ ok: true });
});

test("a HEAD request is not compressed", async () => {
  const response = await app.inject({ method: "HEAD", url: "/large", headers: { "accept-encoding": "br" } });
  expect(response.headers["content-encoding"]).toBeUndefined();
});

test("an encoder that fails sends the answer plain, with no encoding named", async ({ onTestFinished }) => {
  onTestFinished(() => {
    vi.doUnmock("node:zlib");
    vi.resetModules();
  });
  vi.resetModules();
  vi.doMock("node:zlib", async (original) => ({
    ...(await original<typeof import("node:zlib")>()),
    brotliCompress: (_body: Buffer, _options: unknown, callback: (error: Error) => void) => callback(new Error("encoder broke")),
  }));
  const failing = Fastify();
  (await import("./compress.js")).compress(failing);
  failing.get("/large", async () => large);

  const response = await failing.inject({ method: "GET", url: "/large", headers: { "accept-encoding": "br" } });

  expect(response.statusCode).toBe(200);
  expect(response.headers["content-encoding"]).toBeUndefined();
  expect(response.json()).toEqual(large);
  await failing.close();
});
