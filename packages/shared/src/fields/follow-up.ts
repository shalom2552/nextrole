import { terms } from "../copy/terms.js";
import type { FieldOfKind } from "../entity-types.js";
import { isRecord } from "../parse.js";

export interface FollowUp {
  at: string;
  timed: boolean;
  note: string | null;
}

export const followUpField = { key: "followUp", label: terms.followUp.title, kind: "followUp" } as const satisfies FieldOfKind<"followUp">;

export function followUpAt(value: unknown): string | null {
  return isRecord(value) && typeof value.at === "string" ? value.at : null;
}
