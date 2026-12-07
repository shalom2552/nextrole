import { dayMs } from "../clock.js";
import { dayText } from "../days.js";
import type { FieldDefinition } from "../entity-types.js";
import { isRecord } from "../parse.js";
import { zonedInstant } from "../zone.js";

export interface DayTime {
  at: string;
  timed: boolean;
}

export const holdsDayTime = (field: FieldDefinition): boolean => field.kind === "followUp" || field.kind === "reminder";

export const dayOnlyAt = (day: string) => `${day}T00:00:00.000Z`;

function dayOnlyDay(at: string): string {
  const time = Date.parse(at);
  return Number.isNaN(time) ? at : new Date(time + dayMs / 2).toISOString().slice(0, 10);
}

export const whenText = ({ at, timed }: DayTime): string => (timed ? at : dayOnlyDay(at));

export function whenDay(when: DayTime): string {
  if (!when.timed) return dayOnlyDay(when.at);
  const at = new Date(when.at);
  return dayText(at.getFullYear(), at.getMonth(), at.getDate());
}

export const dueAt = (when: DayTime, timeZone: string): string => (when.timed ? when.at : zonedInstant(dayOnlyDay(when.at), "00:00", timeZone));

export function readDayTime(value: unknown): DayTime | null {
  return isRecord(value) && typeof value.at === "string" ? { at: value.at, timed: value.timed === true } : null;
}

export function dayTimeAt(value: unknown): string | null {
  const when = readDayTime(value);
  return when && whenText(when);
}
