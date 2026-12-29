import { terms } from "../copy/terms.js";
import type { FieldOfKind } from "../entity-types.js";
import { isRecord } from "../parse.js";
import { type DayTime, readDayTime } from "./day-time.js";
import type { EntityRecord } from "./entity-values.js";

export interface FollowUp extends DayTime {
  note: string | null;
}

export const followUpField = { key: "followUp", label: terms.followUp.title.one, kind: "followUp", role: "due", calendarNoun: terms.followUp } as const satisfies FieldOfKind<"followUp">;

export function soonestFollowUp(records: readonly EntityRecord[], now: number): number | null {
  let next: number | null = null;
  for (const record of records) {
    const at = readDayTime(record.values[followUpField.key])?.at ?? null;
    const time = at === null ? Number.NaN : Date.parse(at);
    if (time > now && (next === null || time < next)) next = time;
  }
  return next;
}

export function readFollowUp(value: unknown): FollowUp | null {
  const when = readDayTime(value);
  if (when === null || !isRecord(value)) return null;
  return { ...when, note: typeof value.note === "string" ? value.note : null };
}
