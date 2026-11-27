import { terms } from "../copy/terms.js";
import type { FieldOfKind } from "../entity-types.js";
import { isRecord } from "../parse.js";
import type { EntityRecord } from "./entity-values.js";

export interface FollowUp {
  at: string;
  timed: boolean;
  note: string | null;
}

export const followUpField = { key: "followUp", label: terms.followUp.title.one, kind: "followUp" } as const satisfies FieldOfKind<"followUp">;

export function followUpAt(value: unknown): string | null {
  return isRecord(value) && typeof value.at === "string" ? value.at : null;
}

export function soonestFollowUp(records: readonly EntityRecord[], now: number): number | null {
  let next: number | null = null;
  for (const record of records) {
    const at = followUpAt(record.values[followUpField.key]);
    const time = at === null ? Number.NaN : Date.parse(at);
    if (time > now && (next === null || time < next)) next = time;
  }
  return next;
}

export function readFollowUp(value: unknown): FollowUp | null {
  const at = followUpAt(value);
  if (at === null || !isRecord(value)) return null;
  return { at, timed: value.timed === true, note: typeof value.note === "string" ? value.note : null };
}
