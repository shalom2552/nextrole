import { copy, type DayTime, type FollowUp, followUpAhead, resolveFilterDay } from "@nextrole/shared";
import { clockOf, placed } from "../entities/fields/controls";

const words = copy.dashboard.days;

const monday = 1;

const [oneDay, threeDays, oneWeek] = followUpAhead;

function daysToMonday(today: string): number {
  const [year, month, date] = today.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return (monday - weekday + 7) % 7 || 7;
}

interface DayChoice {
  label: string;
  day: string;
}

export const dayAfter = (today: string, days: number) => resolveFilterDay({ days }, today);

export const startDay = (today: string, from: string | undefined) => (from !== undefined && from > today ? from : today);

export function dayChoices(today: string, from?: string): DayChoice[] {
  const start = startDay(today, from);
  const choices =
    start === today
      ? [
          { label: words.tomorrow, day: dayAfter(today, oneDay) },
          { label: words.inDays(threeDays), day: dayAfter(today, threeDays) },
          { label: words.nextMonday, day: dayAfter(today, daysToMonday(today)) },
        ]
      : [
          { label: words.dayLater, day: dayAfter(start, oneDay) },
          { label: words.daysLater(threeDays), day: dayAfter(start, threeDays) },
          { label: words.weekLater, day: dayAfter(start, oneWeek) },
        ];
  return choices.filter((choice, index) => choices.findIndex((other) => other.day === choice.day) === index);
}

export function dayTimeOn(day: string, kept: DayTime | null): DayTime {
  const time = kept?.timed ? clockOf(kept.at) : null;
  return { at: placed(day, time), timed: time !== null };
}

export const followUpAt = (at: DayTime, kept: FollowUp | null): FollowUp => ({ ...at, note: kept?.note ?? null });
