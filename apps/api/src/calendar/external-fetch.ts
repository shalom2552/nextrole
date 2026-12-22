import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { copy, normalizeExternalCalendarUrl } from "@nextrole/shared";

export interface ExternalFetchOptions {
  etag?: string | null;
  lastModified?: string | null;
}

export type ExternalFetchResult =
  | { ok: true; notModified: true; etag: string | null; lastModified: string | null }
  | { ok: true; notModified: false; body: string; etag: string | null; lastModified: string | null }
  | { ok: false; message: string };

export type ExternalFetcher = (url: string, options: ExternalFetchOptions) => Promise<ExternalFetchResult>;

export interface FetcherDependencies {
  lookup?: (hostname: string) => Promise<{ address: string; family: number }[]>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

const defaultTimeoutMs = 10_000;
const defaultMaxBytes = 5 * 1024 * 1024;
const defaultMaxRedirects = 3;
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const errors = copy.server.externalCalendar;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a = 0, b = 0] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function isPublicIp(address: string): boolean {
  const cleaned = address.toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(cleaned);
  if (version === 4) return !isPrivateIpv4(cleaned);
  if (version !== 6) return false;
  if (cleaned === "::" || cleaned === "::1") return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(cleaned);
  if (mapped?.[1]) return !isPrivateIpv4(mapped[1]);
  const first = cleaned.split(":")[0] ?? "";
  if (first.startsWith("fc") || first.startsWith("fd") || first.startsWith("fe8") || first.startsWith("fe9") || first.startsWith("fea") || first.startsWith("feb") || first.startsWith("ff")) {
    return false;
  }
  return true;
}

async function assertPublicHost(hostname: string, lookup: (host: string) => Promise<{ address: string; family: number }[]>): Promise<{ ok: true } | { ok: false; message: string }> {
  const bare = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (bare === "localhost" || bare.endsWith(".localhost") || bare.endsWith(".local") || bare.endsWith(".internal")) {
    return { ok: false, message: errors.urlPrivateError };
  }
  if (isIP(bare) !== 0) {
    return isPublicIp(bare) ? { ok: true } : { ok: false, message: errors.urlPrivateError };
  }
  let records: { address: string; family: number }[];
  try {
    records = await lookup(bare);
  } catch {
    return { ok: false, message: errors.unreachableError };
  }
  if (records.length === 0) return { ok: false, message: errors.unreachableError };
  if (!records.every((record) => isPublicIp(record.address))) return { ok: false, message: errors.urlPrivateError };
  return { ok: true };
}

async function readBodyCapped(response: Response, maxBytes: number): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null && Number(contentLength) > maxBytes) return { ok: false, message: errors.tooLargeError };
  if (!response.body) return { ok: true, text: "" };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, message: errors.tooLargeError };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder("utf-8").decode(merged) };
}

export function createExternalFetcher({
  lookup = (host) => dnsLookup(host, { all: true }),
  fetchImpl = fetch,
  timeoutMs = defaultTimeoutMs,
  maxBytes = defaultMaxBytes,
  maxRedirects = defaultMaxRedirects,
}: FetcherDependencies = {}): ExternalFetcher {
  return async (rawUrl, { etag, lastModified }) => {
    let current = rawUrl;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const checked = normalizeExternalCalendarUrl(current);
      if (!checked.ok) return { ok: false, message: checked.message };
      const parsed = new URL(checked.url);
      const hostOk = await assertPublicHost(parsed.hostname, lookup);
      if (!hostOk.ok) return hostOk;

      const headers = new Headers({ accept: ["text/calendar", "text/plain", "*/*"].join(", ") });
      if (hop === 0) {
        if (etag) headers.set("if-none-match", etag);
        if (lastModified) headers.set("if-modified-since", lastModified);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(checked.url, { method: "GET", headers, redirect: "manual", signal: controller.signal });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return { ok: false, message: errors.timeoutError };
        return { ok: false, message: errors.unreachableError };
      } finally {
        clearTimeout(timer);
      }

      if (redirectStatuses.has(response.status)) {
        const location = response.headers.get("location");
        if (!location) return { ok: false, message: errors.httpError(response.status) };
        if (hop === maxRedirects) return { ok: false, message: errors.redirectError };
        try {
          current = new URL(location, checked.url).toString();
        } catch {
          return { ok: false, message: errors.redirectUrlError };
        }
        continue;
      }

      const nextEtag = response.headers.get("etag") ?? etag ?? null;
      const nextLastModified = response.headers.get("last-modified") ?? lastModified ?? null;

      if (response.status === 304) {
        return { ok: true, notModified: true, etag: nextEtag, lastModified: nextLastModified };
      }
      if (!response.ok) {
        return { ok: false, message: errors.httpError(response.status) };
      }

      const body = await readBodyCapped(response, maxBytes);
      if (!body.ok) return body;
      return { ok: true, notModified: false, body: body.text, etag: nextEtag, lastModified: nextLastModified };
    }
    return { ok: false, message: errors.redirectError };
  };
}
