import type { FieldDefinition } from "../entity-types.js";
import { isRecord } from "../parse.js";

export interface DayTime {
  at: string;
  timed: boolean;
}

export const holdsDayTime = (field: FieldDefinition): boolean => field.kind === "followUp" || field.kind === "reminder";

export function dayTimeAt(value: unknown): string | null {
  return isRecord(value) && typeof value.at === "string" ? value.at : null;
}

export function readDayTime(value: unknown): DayTime | null {
  const at = dayTimeAt(value);
  return at === null || !isRecord(value) ? null : { at, timed: value.timed === true };
}
