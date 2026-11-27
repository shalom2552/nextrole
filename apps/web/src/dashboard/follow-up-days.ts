import { copy, type FollowUp, resolveFilterDay } from "@nextrole/shared";
import { clockOf, placed } from "../entities/fields/controls";

const words = copy.dashboard.days;

const monday = 1;

function daysToMonday(today: string): number {
  const [year, month, date] = today.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return (monday - weekday + 7) % 7 || 7;
}

export interface DayChoice {
  label: string;
  day: string;
}

export const dayAfter = (today: string, days: number) => resolveFilterDay({ days }, today);

export function dayChoices(today: string): DayChoice[] {
  const choices = [
    { label: words.tomorrow, day: dayAfter(today, 1) },
    { label: words.inDays(3), day: dayAfter(today, 3) },
    { label: words.nextMonday, day: dayAfter(today, daysToMonday(today)) },
  ];
  return choices.filter((choice, index) => choices.findIndex((other) => other.day === choice.day) === index);
}

export function followUpOn(day: string, kept: FollowUp | null): FollowUp {
  const time = kept?.timed ? clockOf(kept.at) : null;
  return { at: placed(day, time), timed: time !== null, note: kept?.note ?? null };
}
