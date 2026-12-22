import { copy } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { createExternalFetcher, isPublicIp } from "./external-fetch.js";

describe("isPublicIp", () => {
  test("blocks loopback, private, link-local and mapped private addresses", () => {
    for (const blocked of [
      "127.0.0.1",
      "10.0.0.5",
      "172.16.0.1",
      "172.31.255.254",
      "192.168.1.10",
      "169.254.169.254",
      "0.0.0.0",
      "::1",
      "fc00::1",
      "fd12::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
    ]) {
      expect(isPublicIp(blocked), blocked).toBe(false);
    }
  });

  test("allows public IPv4 and IPv6 addresses", () => {
    for (const allowed of ["142.250.185.78", "1.1.1.1", "2607:f8b0:4005:80b::200e"]) {
      expect(isPublicIp(allowed), allowed).toBe(true);
    }
  });
});

describe("createExternalFetcher", () => {
  const publicLookup = async () => [{ address: "142.250.185.78", family: 4 }];

  test("refuses private resolved addresses without making a request", async () => {
    let called = false;
    const fetcher = createExternalFetcher({
      lookup: async () => [{ address: "127.0.0.1", family: 4 }],
      fetchImpl: async () => {
        called = true;
        return new Response("");
      },
    });
    const result = await fetcher("https://internal.example/basic.ics", {});
    expect(called).toBe(false);
    expect(result).toEqual({ ok: false, message: copy.server.externalCalendar.urlPrivateError });
  });

  test("sends conditional headers and handles 304 Not Modified", async () => {
    const seen: Headers[] = [];
    const fetcher = createExternalFetcher({
      lookup: publicLookup,
      fetchImpl: async (_url, init) => {
        seen.push(new Headers(init?.headers));
        return new Response(null, { status: 304, headers: { etag: '"v2"' } });
      },
    });
    const result = await fetcher("https://calendar.google.com/secret/basic.ics", { etag: '"v1"', lastModified: "Mon, 01 Dec 2026 00:00:00 GMT" });
    expect(seen[0]?.get("if-none-match")).toBe('"v1"');
    expect(seen[0]?.get("if-modified-since")).toBe("Mon, 01 Dec 2026 00:00:00 GMT");
    expect(result).toEqual({ ok: true, notModified: true, etag: '"v2"', lastModified: "Mon, 01 Dec 2026 00:00:00 GMT" });
  });

  test("follows safe redirects and refuses redirects to private addresses", async () => {
    const fetcher = createExternalFetcher({
      lookup: async (host) => (host === "private.local" ? [{ address: "192.168.1.5", family: 4 }] : [{ address: "142.250.185.78", family: 4 }]),
      fetchImpl: async (url) => {
        if (String(url).includes("good-redirect")) return new Response(null, { status: 302, headers: { location: "https://calendar.google.com/final.ics" } });
        if (String(url).includes("bad-redirect")) return new Response(null, { status: 302, headers: { location: "https://private.local/secret.ics" } });
        return new Response("BEGIN:VCALENDAR\r\nEND:VCALENDAR", { status: 200, headers: { etag: '"ok"' } });
      },
    });

    const good = await fetcher("https://example.com/good-redirect", {});
    expect(good).toEqual({ ok: true, notModified: false, body: "BEGIN:VCALENDAR\r\nEND:VCALENDAR", etag: '"ok"', lastModified: null });

    const bad = await fetcher("https://example.com/bad-redirect", {});
    expect(bad).toEqual({ ok: false, message: copy.server.externalCalendar.urlPrivateError });
  });

  test("rejects oversized responses and maps HTTP failures without leaking the URL", async () => {
    const fetcher = createExternalFetcher({
      lookup: publicLookup,
      maxBytes: 10,
      fetchImpl: async (url) => {
        if (String(url).includes("big")) return new Response("0123456789ABCDEF", { status: 200 });
        return new Response("", { status: 404 });
      },
    });

    expect(await fetcher("https://calendar.google.com/big/secret-token", {})).toEqual({ ok: false, message: copy.server.externalCalendar.tooLargeError });
    const missing = await fetcher("https://calendar.google.com/missing/secret-token", {});
    expect(missing).toEqual({ ok: false, message: copy.server.externalCalendar.httpError(404) });
    if (!missing.ok) expect(missing.message).not.toContain("secret-token");
  });
});
