import { dayMs } from "./clock.js";
import type { Settings } from "./settings/settings.js";

export const weekDays = 7;

export const pad = (part: number, width = 2) => String(part).padStart(width, "0");

export const dayText = (year: number, month: number, date: number) => `${pad(year, 4)}-${pad(month + 1)}-${pad(date)}`;

export const dayParts = (day: string) => day.split("-").map(Number) as [number, number, number];

export const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function calendarDate(value: string): string | null {
  const match = datePattern.exec(value);
  if (!match) return null;
  const [, year, month, day] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value : null;
}

export const isCalendarDay = (value: unknown): value is string => typeof value === "string" && calendarDate(value) !== null;

export function utcDay(year: number, month: number, date: number): Date {
  const at = new Date(0);
  at.setUTCFullYear(year, month, date);
  return at;
}

const utcDayText = (at: Date) => dayText(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());

const dateOf = (day: string, days = 0) => {
  const [year, month, date] = dayParts(day);
  return utcDay(year, month - 1, date + days);
};

export const daysAfter = (day: string, days: number) => utcDayText(dateOf(day, days));

export const dayNumber = (day: string) => dateOf(day).getTime() / dayMs;

export const weekdayOf = (day: string) => dateOf(day).getUTCDay();

export const lastDateOf = (year: number, month: number) => utcDay(year, month + 1, 0).getUTCDate();

export const monthDay = (year: number, month: number, date: number) => utcDayText(utcDay(year, month, date));

export type WeekStart = Settings["weekStart"];

export const weekStartOf = (day: string, start: WeekStart) => daysAfter(day, -((weekdayOf(day) + (start === "monday" ? 6 : 0)) % weekDays));

export const weekOf = (day: string, start: WeekStart) => {
  const from = weekStartOf(day, start);
  return { from, to: daysAfter(from, weekDays - 1) };
};

export function monthsAfter(day: string, months: number, date = dayParts(day)[2]): string {
  const [year, month] = dayParts(day);
  return monthDay(year, month - 1 + months, Math.min(date, lastDateOf(year, month - 1 + months)));
}

export const monthStart = (day: string) => `${day.slice(0, 8)}01`;

export function monthWeeks(day: string, start: WeekStart): { from: string; to: string }[] {
  const first = monthStart(day);
  const last = daysAfter(monthsAfter(first, 1), -1);
  const weeks = [weekOf(first, start)];
  for (let week = weeks[0]; week && week.to < last; week = weeks.at(-1)) weeks.push(weekOf(daysAfter(week.to, 1), start));
  return weeks;
}
