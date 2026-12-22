import { copy, dayMs, externalCalendarNameMax, isTimeZone, wallInstant } from "@nextrole/shared";
import ICAL from "ical.js";

export interface ParsedExternalEvent {
  uid: string;
  title: string;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  location: string | null;
  description: string | null;
  url: string | null;
}

export interface ParsedIcalFeed {
  name: string | null;
  events: ParsedExternalEvent[];
}

export interface ParseWindow {
  from: Date;
  to: Date;
}

const maxEventsPerFeed = 5_000;
const maxIterationsPerSeries = 20_000;
const maxTitleLength = 200;
const maxLocationLength = 500;
const maxDescriptionLength = 4_000;
const maxUrlLength = 2_048;

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > maxUrlLength) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) && n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    });
}

function cleanLocation(event: ICAL.Event): string | null {
  const raw = typeof event.location === "string" ? event.location : "";
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLocationLength) : null;
}

function cleanUrl(component: ICAL.Component): string | null {
  const direct = safeHttpUrl(component.getFirstPropertyValue("url"));
  if (direct) return direct;
  const conference = safeHttpUrl(component.getFirstPropertyValue("conference"));
  if (conference) return conference;
  return null;
}

function cleanDescription(event: ICAL.Event): string | null {
  const raw = typeof event.description === "string" ? event.description : "";
  if (raw.trim().length === 0) return null;
  const withLinks = raw
    .replace(/\r\n?/g, "\n")
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
      const label = inner.replace(/<[^>]+>/g, "").trim();
      const safe = safeHttpUrl(href);
      if (!safe) return label;
      if (label.length === 0 || label === safe || label === href) return safe;
      return `${label} (${safe})`;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  const decoded = decodeHtmlEntities(withLinks);
  const normalized = decoded
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return normalized.length > 0 ? normalized.slice(0, maxDescriptionLength) : null;
}

function registerTimezones(root: ICAL.Component) {
  for (const tzComponent of root.getAllSubcomponents("vtimezone")) {
    const tzid = tzComponent.getFirstPropertyValue("tzid");
    if (typeof tzid !== "string" || tzid.length === 0) continue;
    if (!ICAL.TimezoneService.has(tzid)) {
      ICAL.TimezoneService.register(new ICAL.Timezone(tzComponent));
    }
  }
}

function ownerEmailOf(root: ICAL.Component): string | null {
  const calName = root.getFirstPropertyValue("x-wr-calname");
  if (typeof calName !== "string") return null;
  const trimmed = calName.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
}

function calendarNameOf(root: ICAL.Component): string | null {
  const calName = root.getFirstPropertyValue("x-wr-calname");
  if (typeof calName !== "string") return null;
  const trimmed = calName.trim();
  return trimmed.length > 0 ? trimmed.slice(0, externalCalendarNameMax) : null;
}

function isSkippedComponent(component: ICAL.Component, ownerEmail: string | null): boolean {
  const status = component.getFirstPropertyValue("status");
  if (typeof status === "string" && status.toUpperCase() === "CANCELLED") return true;
  if (ownerEmail !== null) {
    for (const attendee of component.getAllProperties("attendee")) {
      const raw = String(attendee.getFirstValue() ?? "")
        .replace(/^mailto:/i, "")
        .trim()
        .toLowerCase();
      if (raw !== ownerEmail) continue;
      const partstat = attendee.getParameter("partstat");
      if (typeof partstat === "string" && partstat.toUpperCase() === "DECLINED") return true;
    }
  }
  return false;
}

function titleOf(event: ICAL.Event): string {
  const summary = typeof event.summary === "string" ? event.summary.trim() : "";
  return summary.length > 0 ? summary.slice(0, maxTitleLength) : copy.calendar.busyFallback;
}

function toUtcDay(time: ICAL.Time): Date {
  return new Date(Date.UTC(time.year, time.month - 1, time.day));
}

function toInstant(time: ICAL.Time, prop: ICAL.Property | null): Date {
  if (time.isDate) return toUtcDay(time);
  const tzid = prop?.getParameter("tzid");
  if (typeof tzid === "string" && time.zone === ICAL.Timezone.localTimezone && isTimeZone(tzid)) {
    const day = `${String(time.year).padStart(4, "0")}-${String(time.month).padStart(2, "0")}-${String(time.day).padStart(2, "0")}`;
    const minutes = time.hour * 60 + time.minute;
    return new Date(Date.parse(wallInstant(day, minutes, tzid)) + time.second * 1_000);
  }
  return time.toJSDate();
}

function boundsOf(startTime: ICAL.Time, endTime: ICAL.Time | null, startProp: ICAL.Property | null, endProp: ICAL.Property | null): { startAt: Date; endAt: Date; allDay: boolean } | null {
  const allDay = startTime.isDate;
  const startAt = toInstant(startTime, startProp);
  if (Number.isNaN(startAt.getTime())) return null;
  if (allDay) {
    const rawEnd = endTime ? toInstant(endTime, endProp) : new Date(startAt.getTime() + dayMs);
    const endAt = Number.isNaN(rawEnd.getTime()) || rawEnd <= startAt ? new Date(startAt.getTime() + dayMs) : rawEnd;
    return { startAt, endAt, allDay: true };
  }
  if (!endTime) return null;
  const endAt = toInstant(endTime, endProp);
  if (Number.isNaN(endAt.getTime()) || endAt <= startAt) return null;
  return { startAt, endAt, allDay: false };
}

function overlaps(startAt: Date, endAt: Date, window: ParseWindow): boolean {
  return endAt > window.from && startAt < window.to;
}

export function parseIcalFeed(source: string, window: ParseWindow): ParsedIcalFeed {
  let root: ICAL.Component;
  try {
    const jcal = ICAL.parse(source);
    root = new ICAL.Component(jcal);
  } catch {
    throw new Error(copy.server.externalCalendar.parseError);
  }
  if (root.name !== "vcalendar") throw new Error(copy.server.externalCalendar.parseError);

  registerTimezones(root);
  const ownerEmail = ownerEmailOf(root);
  const name = calendarNameOf(root);

  const vevents = root.getAllSubcomponents("vevent");
  const masters = new Map<string, ICAL.Event[]>();
  const exceptions: ICAL.Event[] = [];

  for (const comp of vevents) {
    let event: ICAL.Event;
    try {
      event = new ICAL.Event(comp);
    } catch {
      continue;
    }
    if (!event.startDate) continue;
    if (event.isRecurrenceException()) {
      exceptions.push(event);
    } else {
      const uid = event.uid || `${masters.size}`;
      const list = masters.get(uid) ?? [];
      list.push(event);
      masters.set(uid, list);
    }
  }

  for (const exception of exceptions) {
    const list = masters.get(exception.uid);
    if (!list) continue;
    for (const master of list) {
      if (master.isRecurring()) {
        try {
          master.relateException(exception);
        } catch {}
      }
    }
  }

  const events: ParsedExternalEvent[] = [];
  const emittedExceptions = new Set<string>();

  const pushEvent = (uid: string, event: ICAL.Event, startTime: ICAL.Time, endTime: ICAL.Time | null) => {
    if (events.length >= maxEventsPerFeed) return;
    if (isSkippedComponent(event.component, ownerEmail)) return;
    const bounds = boundsOf(startTime, endTime, event.component.getFirstProperty("dtstart"), event.component.getFirstProperty("dtend"));
    if (!bounds || !overlaps(bounds.startAt, bounds.endAt, window)) return;
    events.push({
      uid,
      title: titleOf(event),
      ...bounds,
      location: cleanLocation(event),
      description: cleanDescription(event),
      url: cleanUrl(event.component),
    });
  };

  for (const [uid, list] of masters) {
    for (const master of list) {
      if (events.length >= maxEventsPerFeed) break;
      if (!master.isRecurring()) {
        pushEvent(uid, master, master.startDate, master.endDate);
        continue;
      }
      let iterator: ICAL.RecurExpansion;
      try {
        iterator = master.iterator();
      } catch {
        continue;
      }
      let steps = 0;
      for (let next = iterator.next(); next && steps < maxIterationsPerSeries && events.length < maxEventsPerFeed; next = iterator.next(), steps++) {
        const nextDate = toInstant(next, master.component.getFirstProperty("dtstart"));
        if (nextDate >= window.to) break;
        const details = master.getOccurrenceDetails(next);
        if (details.item.isRecurrenceException()) {
          emittedExceptions.add(`${uid}:${details.recurrenceId.toString()}`);
        }
        pushEvent(uid, details.item, details.startDate, details.endDate);
      }
    }
  }

  for (const exception of exceptions) {
    if (events.length >= maxEventsPerFeed) break;
    const uid = exception.uid || "";
    const recKey = `${uid}:${exception.recurrenceId?.toString() ?? ""}`;
    if (emittedExceptions.has(recKey)) continue;
    pushEvent(uid, exception, exception.startDate, exception.endDate);
  }

  events.sort((a, b) => a.startAt.getTime() - b.startAt.getTime() || a.endAt.getTime() - b.endAt.getTime() || a.uid.localeCompare(b.uid));
  return { name, events };
}
