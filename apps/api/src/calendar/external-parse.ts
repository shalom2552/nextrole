import { setImmediate as nextTurn } from "node:timers/promises";
import { copy, dayMs, externalCalendarNameMax, isTimeZone, safeHttpUrl, wallInstant } from "@nextrole/shared";
import ICAL from "ical.js";
import { eventNotes } from "./external-notes.js";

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
  skipped: number;
}

export interface ParseWindow {
  from: Date;
  to: Date;
}

interface CalendarSource {
  props: string[];
  zones: string[][];
  events: string[][];
}

const maxEventsPerFeed = 5_000;
const maxStepsPerSeries = 20_000;
const maxStepsPerFeed = 100_000;
const turnMs = 20;
const maxTitleLength = 200;
const maxLocationLength = 500;

const secondsEach: Partial<Record<string, number>> = { SECONDLY: 1, MINUTELY: 60, HOURLY: 3_600, DAILY: 86_400, WEEKLY: 604_800 };

function calendarsIn(source: string): CalendarSource[] {
  const calendars: CalendarSource[] = [];
  let calendar: CalendarSource | null = null;
  let block: { name: string; lines: string[] } | null = null;
  for (const line of source.replaceAll("\0", "").split(/\r\n|\n|\r/)) {
    if (!/^(?:[ \t]|[\w.-]+[;:])/.test(line)) continue;
    const [, edge, named] = /^(BEGIN|END):(\S+)\s*$/i.exec(line)?.map((part) => part.toUpperCase()) ?? [];
    if (edge === "BEGIN" && named === "VCALENDAR") {
      calendar = { props: [line], zones: [], events: [] };
      block = null;
    }
    if (!calendar || (edge === "BEGIN" && named === "VCALENDAR")) continue;
    if (edge === "END" && named === "VCALENDAR") {
      calendar.props.push(line);
      calendars.push(calendar);
      calendar = null;
    } else if (edge === "BEGIN" && named && (!block || named === "VEVENT")) {
      block = { name: named, lines: [line] };
    } else if (block) {
      block.lines.push(line);
      if (edge !== "END" || named !== block.name) continue;
      if (block.name === "VEVENT") calendar.events.push(block.lines);
      if (block.name === "VTIMEZONE") calendar.zones.push(block.lines);
      block = null;
    } else {
      calendar.props.push(line);
    }
  }
  return calendars;
}

function componentOf(lines: readonly string[]): ICAL.Component | null {
  try {
    return new ICAL.Component(ICAL.parse(lines.join("\r\n")));
  } catch {
    return null;
  }
}

function textOf(component: ICAL.Component, name: string): string | null {
  const value = component.getFirstPropertyValue(name);
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function cleanLocation(event: ICAL.Event): string | null {
  const cleaned = (event.location ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLocationLength) : null;
}

function isSkippedComponent(component: ICAL.Component, ownerEmail: string | null): boolean {
  if (textOf(component, "status")?.toUpperCase() === "CANCELLED") return true;
  if (ownerEmail === null) return false;
  return component.getAllProperties("attendee").some((attendee) => {
    const email = String(attendee.getFirstValue() ?? "")
      .replace(/^mailto:/i, "")
      .trim()
      .toLowerCase();
    return email === ownerEmail && String(attendee.getParameter("partstat") ?? "").toUpperCase() === "DECLINED";
  });
}

function instantOf(time: ICAL.Time, prop: ICAL.Property | null, feedZone: string | null): number {
  if (time.isDate) return Date.UTC(time.year, time.month - 1, time.day);
  if (time.zone !== ICAL.Timezone.localTimezone) return time.toJSDate().getTime();
  const named = prop?.getParameter("tzid");
  const zone = isTimeZone(named) ? named : feedZone;
  if (zone === null) return time.toJSDate().getTime();
  const day = new Date(Date.UTC(time.year, time.month - 1, time.day)).toISOString().slice(0, 10);
  return Date.parse(wallInstant(day, time.hour * 60 + time.minute, zone)) + time.second * 1_000;
}

function firstStart(event: ICAL.Event, from: number, instant: (time: ICAL.Time) => number): ICAL.Time | null {
  const start = event.startDate;
  const rules = event.component.getAllProperties("rrule").map((prop) => prop.getFirstValue() as ICAL.Recur);
  const [rule] = rules;
  if (!rule || rules.length > 1 || event.component.hasProperty("rdate")) return start;
  const until = rule.until as ICAL.Time | null;
  if (until && until.toJSDate().getTime() < from) return null;
  const every = (secondsEach[rule.freq] ?? 0) * Math.max(1, rule.interval);
  if (rule.count || every === 0) return start;
  const periods = Math.floor((from - instant(start)) / 1_000 / every) - 1;
  if (periods <= 0) return start;
  const jumped = start.clone();
  const seconds = periods * every;
  jumped.adjust(Math.floor(seconds / 86_400), 0, 0, seconds % 86_400);
  return jumped;
}

export async function parseIcalFeed(source: string, window: ParseWindow): Promise<ParsedIcalFeed> {
  const calendars = calendarsIn(source);
  if (calendars.length === 0) throw new Error(copy.server.externalCalendar.parseError);

  const from = window.from.getTime();
  const to = window.to.getTime();
  const events: ParsedExternalEvent[] = [];
  let name: string | null = null;
  let found = 0;
  let skipped = 0;
  let steps = 0;
  let turnEnds = performance.now() + turnMs;

  async function breathe() {
    if (performance.now() < turnEnds) return;
    await nextTurn();
    turnEnds = performance.now() + turnMs;
  }

  for (const calendar of calendars) {
    const root = componentOf(calendar.props) ?? new ICAL.Component("vcalendar");
    for (const lines of calendar.zones) {
      const zone = componentOf(lines);
      if (zone?.hasProperty("tzid")) root.addSubcomponent(zone);
    }
    const calendarName = textOf(root, "x-wr-calname");
    name ??= calendarName?.slice(0, externalCalendarNameMax) ?? null;
    const ownerEmail = calendarName && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(calendarName) ? calendarName.toLowerCase() : null;
    const namedZone = textOf(root, "x-wr-timezone");
    const feedZone = isTimeZone(namedZone) ? namedZone : null;

    const push = (event: ICAL.Event, startAt: number, endAt: number) => {
      if (startAt >= to || (endAt <= from && startAt < from) || isSkippedComponent(event.component, ownerEmail)) return;
      events.push({
        uid: event.uid ?? "",
        title: event.summary?.trim().slice(0, maxTitleLength) || copy.calendar.busyFallback,
        startAt: new Date(startAt),
        endAt: new Date(endAt),
        allDay: event.startDate.isDate,
        location: cleanLocation(event),
        description: eventNotes(event.description),
        url: safeHttpUrl(event.component.getFirstPropertyValue("url")) ?? safeHttpUrl(event.component.getFirstPropertyValue("conference")),
      });
    };

    const startOf = (event: ICAL.Event) => {
      const prop = event.component.getFirstProperty("dtstart");
      return (time: ICAL.Time) => instantOf(time, prop, feedZone);
    };

    const pushOnce = (event: ICAL.Event) => {
      const instant = startOf(event);
      const startAt = instant(event.startDate);
      const endProp = event.component.getFirstProperty("dtend");
      const endAt = endProp ? instantOf(event.endDate, endProp, feedZone) : instant(event.endDate);
      if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) throw new Error("unreadable date");
      push(event, startAt, Math.max(endAt, event.startDate.isDate ? startAt + dayMs : startAt));
    };

    const singles: ICAL.Event[] = [];
    const series: ICAL.Event[] = [];
    const moved = new Map<string, ICAL.Event>();
    const later = new Map<string, ICAL.Event[]>();
    const movedKey = (event: ICAL.Event, instant: number) => `${event.uid}\0${instant}`;

    for (const lines of calendar.events) {
      found++;
      await breathe();
      const component = componentOf(lines);
      try {
        if (!component) throw new Error("unreadable event");
        root.addSubcomponent(component);
        const event = new ICAL.Event(component, { exceptions: [] });
        if (!event.startDate) throw new Error("no start");
        if (event.isRecurrenceException()) {
          moved.set(movedKey(event, instantOf(event.recurrenceId, component.getFirstProperty("recurrence-id"), feedZone)), event);
          if (event.modifiesFuture()) later.set(event.uid, [...(later.get(event.uid) ?? []), event]);
        } else {
          (event.isRecurring() ? series : singles).push(event);
        }
      } catch {
        skipped++;
      }
    }

    for (const event of [...singles, ...moved.values()]) {
      await breathe();
      try {
        pushOnce(event);
      } catch {
        skipped++;
      }
    }

    for (const event of series) {
      try {
        const instant = startOf(event);
        for (const change of later.get(event.uid) ?? []) event.relateException(change);
        const lengthMs = instant(event.endDate) - instant(event.startDate);
        const seen = from - Math.max(0, lengthMs) - 2 * dayMs;
        const start = firstStart(event, seen, instant);
        if (!start) continue;
        const dates = new ICAL.RecurExpansion({ component: event.component, dtstart: start });
        const left = new Set(event.component.getAllProperties("exdate").flatMap((prop) => prop.getValues().map((time) => instantOf(time as ICAL.Time, prop, feedZone))));
        for (let own = 0; own < maxStepsPerSeries && steps < maxStepsPerFeed; own++, steps++) {
          const next = dates.next();
          if (!next) break;
          await breathe();
          const startAt = instant(next);
          if (startAt >= to) break;
          if (startAt < seen || left.has(startAt) || moved.has(movedKey(event, startAt))) continue;
          const { item, startDate, endDate } = event.getOccurrenceDetails(next);
          const itemInstant = item === event ? instant : startOf(item);
          const begins = itemInstant(startDate);
          push(item, begins, Math.max(itemInstant(endDate), startDate.isDate ? begins + dayMs : begins));
        }
      } catch {
        skipped++;
      }
    }
  }

  if (found > 0 && skipped >= found && events.length === 0) throw new Error(copy.server.externalCalendar.parseError);
  events.sort((a, b) => a.startAt.getTime() - b.startAt.getTime() || a.endAt.getTime() - b.endAt.getTime() || a.uid.localeCompare(b.uid));
  return { name, events: events.slice(0, maxEventsPerFeed), skipped };
}
