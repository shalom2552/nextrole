import { copy } from "../copy/index.js";
import type { DatedRange } from "./dated.js";

export const externalCalendarsPath = "/api/calendar/external";
export const externalCalendarPath = (id: string) => `${externalCalendarsPath}/${id}`;
export const externalCalendarSyncPath = (id: string) => `${externalCalendarsPath}/${id}/sync`;
export const externalBusyPath = "/api/calendar/busy";
export const externalBusyQuery = (range: DatedRange) => `${externalBusyPath}?${new URLSearchParams({ ...range })}`;

export const externalCalendarNameMax = 80;
export const externalCalendarUrlMax = 2048;

export interface ExternalCalendar {
  id: string;
  name: string;
  source: string;
  host: string;
  lastFetchedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalCalendarInput {
  url: string;
  name?: string;
}

export interface ExternalCalendarUpdate {
  url?: string;
  name?: string;
}

export interface ExternalCalendarEvent {
  id: string;
  calendarId: string;
  calendarName: string;
  title: string;
  day: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  location: string | null;
  description: string | null;
  url: string | null;
}

export interface ExternalBusyAnswer {
  items: ExternalCalendarEvent[];
}

export type ExternalUrlCheck = { ok: true; url: string; host: string; source: string } | { ok: false; message: string };

const sources = copy.app.settings.calendar.connected.sources;
const errors = copy.server.externalCalendar;

export function externalCalendarSource(host: string): string {
  const lower = host.toLowerCase();
  if (lower === "calendar.google.com" || lower.endsWith(".calendar.google.com") || lower.endsWith(".google.com")) return sources.google;
  if (lower === "icloud.com" || lower.endsWith(".icloud.com")) return sources.icloud;
  if (lower === "outlook.live.com" || lower === "outlook.office365.com" || lower === "outlook.office.com") return sources.outlook;
  return lower;
}

export function safeHttpUrl(raw: unknown, maxLength = externalCalendarUrlMax): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeExternalCalendarUrl(raw: string): ExternalUrlCheck {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, message: errors.urlRequiredError };
  if (trimmed.length > externalCalendarUrlMax) return { ok: false, message: errors.urlTooLongError };
  const normalized = trimmed.replace(/^webcal:\/\//i, "https://");
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, message: errors.urlFormatError };
  }
  if (parsed.protocol !== "https:" || parsed.hostname.length === 0) return { ok: false, message: errors.urlFormatError };
  const host = parsed.hostname.toLowerCase();
  return { ok: true, url: parsed.toString(), host, source: externalCalendarSource(host) };
}
