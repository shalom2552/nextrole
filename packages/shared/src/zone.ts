import { dayMs } from "./clock.js";
import { daysAfter } from "./days.js";

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value === "") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

function zoneFormat(timeZone: string): Intl.DateTimeFormat {
  let format = zoneFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    zoneFormats.set(timeZone, format);
  }
  return format;
}

function zoneParts(ms: number, timeZone: string) {
  const parts = zoneFormat(timeZone).formatToParts(new Date(ms));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

const partsDay = (p: ReturnType<typeof zoneParts>) => `${p.year.padStart(4, "0")}-${p.month}-${p.day}`;

export function zonedDay(at: Date, timeZone: string): string {
  return partsDay(zoneParts(at.getTime(), timeZone));
}

export function localDateTime(iso: string, timeZone: string): string {
  const p = zoneParts(Date.parse(iso), timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

const wallOf = (ms: number, timeZone: string) => {
  const p = zoneParts(ms, timeZone);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
};

export function zonedInstant(date: string, time: string, timeZone: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const [before, after] = [wall - dayMs, wall + dayMs].map((near) => wall - (wallOf(near, timeZone) - near)) as [number, number];
  const fitting = [before, after].filter((at) => wallOf(at, timeZone) === wall);
  return new Date(fitting.length > 0 ? Math.min(...fitting) : before).toISOString();
}

export const minutesInDay = 1440;

const pad = (part: number) => String(part).padStart(2, "0");

export function zonedWall(iso: string, timeZone: string): { day: string; minutes: number } {
  const p = zoneParts(Date.parse(iso), timeZone);
  return { day: partsDay(p), minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export function wallInstant(day: string, minutes: number, timeZone: string): string {
  const next = Math.floor(minutes / minutesInDay);
  const left = minutes - next * minutesInDay;
  return zonedInstant(daysAfter(day, next), `${pad(Math.floor(left / 60))}:${pad(left % 60)}`, timeZone);
}
