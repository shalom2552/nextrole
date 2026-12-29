import type { IncomingMessage, OutgoingHttpHeaders } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { addAbortSignal, type Readable } from "node:stream";
import { copy, normalizeExternalCalendarUrl } from "@nextrole/shared";
import { isPrivateHost, PrivateAddressError, publicLookup, type Resolve } from "../network.js";

export interface ExternalFetchOptions {
  etag?: string | null;
  lastModified?: string | null;
}

export type ExternalFetchResult =
  | { ok: true; notModified: true; etag: string | null; lastModified: string | null }
  | { ok: true; notModified: false; body: string; etag: string | null; lastModified: string | null }
  | { ok: false; message: string };

export type ExternalFetcher = (url: string, options: ExternalFetchOptions) => Promise<ExternalFetchResult>;

export type FeedResponse = Readable & Pick<IncomingMessage, "statusCode" | "headers">;

export type FeedRequest = (url: string, options: { headers: OutgoingHttpHeaders; signal: AbortSignal; lookup: LookupFunction }) => Promise<FeedResponse>;

export interface FetcherDependencies {
  resolve?: Resolve;
  request?: FeedRequest;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

const defaultTimeoutMs = 10_000;
const defaultMaxBytes = 5 * 1024 * 1024;
const defaultMaxRedirects = 3;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const errors = copy.server.externalCalendar;

const requestFeed: FeedRequest = (url, options) =>
  new Promise((resolve, reject) => {
    httpsRequest(url, { ...options, agent: false }, resolve)
      .on("error", reject)
      .end();
  });

async function readCapped(response: FeedResponse, maxBytes: number): Promise<string | null> {
  if (Number(response.headers["content-length"]) > maxBytes) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response as AsyncIterable<Uint8Array>) {
    total += chunk.byteLength;
    if (total > maxBytes) return null;
    chunks.push(chunk);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

export function createExternalFetcher({
  resolve,
  request = requestFeed,
  timeoutMs = defaultTimeoutMs,
  maxBytes = defaultMaxBytes,
  maxRedirects = defaultMaxRedirects,
}: FetcherDependencies = {}): ExternalFetcher {
  const lookup = publicLookup(resolve);

  async function follow(rawUrl: string, { etag, lastModified }: ExternalFetchOptions, signal: AbortSignal): Promise<ExternalFetchResult> {
    let current = rawUrl;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const checked = normalizeExternalCalendarUrl(current);
      if (!checked.ok) return { ok: false, message: checked.message };
      if (isPrivateHost(checked.host)) return { ok: false, message: errors.urlPrivateError };

      const headers: OutgoingHttpHeaders = { accept: "text/calendar, text/plain, */*", "accept-encoding": "identity", "user-agent": copy.app.appName };
      if (hop === 0 && etag) headers["if-none-match"] = etag;
      if (hop === 0 && lastModified) headers["if-modified-since"] = lastModified;

      const response = addAbortSignal(signal, await request(checked.url, { headers, signal, lookup }));
      try {
        const status = response.statusCode ?? 0;
        if (redirectStatuses.has(status)) {
          const { location } = response.headers;
          if (!location) return { ok: false, message: errors.httpError(status) };
          if (!URL.canParse(location, checked.url)) return { ok: false, message: errors.redirectUrlError };
          current = new URL(location, checked.url).toString();
          continue;
        }

        const next = { etag: response.headers.etag ?? null, lastModified: response.headers["last-modified"] ?? null };
        if (status === 304) return { ok: true, notModified: true, etag: next.etag ?? etag ?? null, lastModified: next.lastModified ?? lastModified ?? null };
        if (status < 200 || status >= 300) return { ok: false, message: errors.httpError(status) };

        const body = await readCapped(response, maxBytes);
        return body === null ? { ok: false, message: errors.tooLargeError } : { ok: true, notModified: false, body, ...next };
      } finally {
        response.destroy();
      }
    }
    return { ok: false, message: errors.redirectError };
  }

  return async (url, options) => {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      return await follow(url, options, signal);
    } catch (error) {
      if (error instanceof PrivateAddressError) return { ok: false, message: errors.urlPrivateError };
      return { ok: false, message: signal.aborted ? errors.timeoutError : errors.unreachableError };
    }
  };
}
