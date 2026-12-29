import { copy, dayNumber, daysAfter, formatDay, formatDayRange, monthStart, monthsAfter, monthWeeks, type WeekStart, weekDays, weekOf } from "@nextrole/shared";
import type { CalendarView } from "./ViewSwitch";

export interface Week {
  from: string;
  to: string;
}

export interface ViewShape {
  oneDay: boolean;
  weekStart: WeekStart;
  first: (day: string) => string;
  step: (at: string, by: number) => string;
  weeks: (start: string) => Week[];
  days: (start: string) => string[];
  own: (start: string) => string[];
  ahead: (start: string) => Week[];
  title: (start: string, thisYear: string, phone: boolean) => string;
  previous: string;
  next: string;
  loadError: string;
}

const words = copy.calendar;

export const daysOf = (from: string, length: number) => Array.from({ length }, (_, index) => daysAfter(from, index));
export const gridDays = (weeks: readonly Week[]) => daysOf(weeks[0]?.from ?? "", weeks.length * weekDays);
export const weekRanges = (weeks: readonly Week[], timeZone: string, weekStart: WeekStart) => weeks.map(({ from, to }) => ({ from, to, timeZone, weekStart }));
export const monthTitle = (month: string) => formatDay(month, { month: "long", year: "numeric" });

function monthShape(weekStart: WeekStart): ViewShape {
  const weeks = (start: string) => monthWeeks(start, weekStart);
  return {
    oneDay: false,
    weekStart,
    first: monthStart,
    step: (at, by) => monthsAfter(monthStart(at), by),
    weeks,
    days: (start) => gridDays(weeks(start)),
    own: (start) => daysOf(start, dayNumber(monthsAfter(start, 1)) - dayNumber(start)),
    ahead: (start) => [-1, 1].flatMap((by) => weeks(monthsAfter(start, by))),
    title: (start, thisYear) => (start.slice(0, 4) === thisYear ? formatDay(start, { month: "long" }) : monthTitle(start)),
    previous: words.previousMonth,
    next: words.nextMonth,
    loadError: words.monthLoadError,
  };
}

export function viewShape(view: CalendarView, weekStart: WeekStart): ViewShape {
  if (view === "month") return monthShape(weekStart);
  const oneDay = view === "day";
  const length = oneDay ? 1 : weekDays;
  const days = (start: string) => daysOf(start, length);
  return {
    oneDay,
    weekStart,
    first: view === "week" ? (day) => weekOf(day, weekStart).from : (day) => day,
    step: (at, by) => daysAfter(at, by * length),
    weeks: (start) => [weekOf(start, weekStart)],
    days,
    own: days,
    ahead: (start) => (view === "list" ? [] : [-weekDays, weekDays].map((by) => weekOf(daysAfter(start, by), weekStart))),
    title: (start, thisYear, phone) => {
      const last = daysAfter(start, length - 1);
      const twoYears = start.slice(0, 4) !== last.slice(0, 4);
      const year = (start.slice(0, 4) !== thisYear || twoYears) && !(phone && twoYears);
      return view === "week" ? formatDayRange(start, last, year) : formatDay(start, { weekday: "short", month: "short", day: "numeric", ...(year && { year: "numeric" }) });
    },
    previous: oneDay ? words.previousDay : words.previousWeek,
    next: oneDay ? words.nextDay : words.nextWeek,
    loadError: words.loadError,
  };
}
