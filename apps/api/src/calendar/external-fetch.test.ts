import type { OutgoingHttpHeaders } from "node:http";
import { Readable } from "node:stream";
import { copy } from "@nextrole/shared";
import { describe, expect, test } from "vitest";
import { createExternalFetcher, type FeedResponse } from "./external-fetch.js";

const errors = copy.server.externalCalendar;
const feedUrl = "https://calendar.example.com/secret/basic.ics";
const calendar = "BEGIN:VCALENDAR\r\nEND:VCALENDAR";

function answer(statusCode: number, body: string | Readable = "", headers: Record<string, string> = {}): FeedResponse {
  return Object.assign(typeof body === "string" ? Readable.from([Buffer.from(body)]) : body, { statusCode, headers });
}

describe("createExternalFetcher", () => {
  test("refuses private addresses, in the link or behind the name, before it connects", async () => {
    const links = ["https://127.0.0.1/x", "https://localhost/x", "https://[::ffff:127.0.0.1]:8443/x", "https://[64:ff9b::7f00:1]/x", "https://[::ffff:100.100.1.1]/x"];
    let asked = 0;
    const byLink = createExternalFetcher({
      request: async () => {
        asked++;
        return answer(200, calendar);
      },
    });
    for (const link of links) expect(await byLink(link, {}), link).toEqual({ ok: false, message: errors.urlPrivateError });
    expect(asked).toBe(0);

    const byName = createExternalFetcher({ resolve: (_host, done) => done(null, [{ address: "127.0.0.1", family: 4 }]) });
    expect(await byName("https://rebound.example/x", {})).toEqual({ ok: false, message: errors.urlPrivateError });
  });

  test("sends the validators and keeps them on 304, and forgets them when a full answer brings none", async () => {
    const seen: OutgoingHttpHeaders[] = [];
    let status = 304;
    const fetcher = createExternalFetcher({
      request: async (_url, { headers }) => {
        seen.push(headers);
        return status === 304 ? answer(304) : answer(200, calendar);
      },
    });
    const validators = { etag: '"v1"', lastModified: "Mon, 01 Dec 2026 00:00:00 GMT" };
    expect(await fetcher(feedUrl, validators)).toEqual({ ok: true, notModified: true, ...validators });
    expect(seen[0]).toMatchObject({ "if-none-match": '"v1"', "if-modified-since": validators.lastModified });

    status = 200;
    expect(await fetcher(feedUrl, validators)).toEqual({ ok: true, notModified: false, body: calendar, etag: null, lastModified: null });
  });

  test("follows redirects, but not to a private address or for ever", async () => {
    const targets: Record<string, string> = { good: "https://calendar.example.com/final.ics", bad: "https://192.168.1.5/secret.ics", loop: "https://calendar.example.com/loop" };
    const fetcher = createExternalFetcher({
      request: async (url) => {
        const target = targets[new URL(url).pathname.slice(1)];
        return target ? answer(302, "", { location: target }) : answer(200, calendar);
      },
    });
    expect(await fetcher("https://calendar.example.com/good", {})).toMatchObject({ ok: true, body: calendar });
    expect(await fetcher("https://calendar.example.com/bad", {})).toEqual({ ok: false, message: errors.urlPrivateError });
    expect(await fetcher("https://calendar.example.com/loop", {})).toEqual({ ok: false, message: errors.redirectError });
  });

  test("answers a body that is too large, stalls or breaks with its own error", async () => {
    const stalled = new Readable({ read() {} });
    stalled.push("B");
    const broken = new Readable({
      read() {
        this.destroy(new Error("reset"));
      },
    });
    const fetching = (body: string | Readable) => createExternalFetcher({ maxBytes: 40, timeoutMs: 100, request: async () => answer(200, body) })(feedUrl, {});
    expect(await fetching("x".repeat(41))).toEqual({ ok: false, message: errors.tooLargeError });
    expect(await fetching(stalled)).toEqual({ ok: false, message: errors.timeoutError });
    expect(await fetching(broken)).toEqual({ ok: false, message: errors.unreachableError });
  });

  test("names the status of a refused request", async () => {
    expect(await createExternalFetcher({ request: async () => answer(404) })(feedUrl, {})).toEqual({ ok: false, message: errors.httpError(404) });
  });
});
