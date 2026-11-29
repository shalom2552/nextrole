import { isRecord } from "../parse.js";

export interface DayTime {
  at: string;
  timed: boolean;
}

export function dayTimeAt(value: unknown): string | null {
  return isRecord(value) && typeof value.at === "string" ? value.at : null;
}

export function readDayTime(value: unknown): DayTime | null {
  const at = dayTimeAt(value);
  return at === null || !isRecord(value) ? null : { at, timed: value.timed === true };
}
