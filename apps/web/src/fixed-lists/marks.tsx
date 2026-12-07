import { copy, daysSince, type EntityValues, type FixedListSlug, dayTimeAt, followUpField, type WaitingState, waitingStates } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { DotName } from "../option-lists/OptionBadge";

type Tone = "attention" | "notice";

interface FixedListMarks {
  tones: Readonly<Record<string, Tone>>;
  minWidth: number;
  age?: (value: string, values: EntityValues, today: string) => string | null;
}

const waitingTones: Record<WaitingState, Tone> = {
  followUpDue: "attention",
  quiet: "notice",
};

const overdue = copy.optionLists.fixed.waitingStates.followUpOverdue;

function followUpOverdue(value: string, values: EntityValues, today: string): string | null {
  const at = value === "followUpDue" ? dayTimeAt(values[followUpField.key]) : null;
  const days = at === null ? 0 : daysSince(at, today);
  return days > 0 ? overdue(days) : null;
}

export const fixedListMarks: Partial<Record<FixedListSlug, FixedListMarks>> = {
  [waitingStates.slug]: { tones: waitingTones, minWidth: 220, age: followUpOverdue },
};

const dotTones: Record<Tone, string> = {
  attention: "bg-primary",
  notice: "border border-primary",
};

export function FixedValueMark({ label, tone, age }: { label: string; tone: Tone; age?: string | null }) {
  return (
    <DotName slot="value-mark" dot={<span aria-hidden className={cn("inline-block size-option-dot shrink-0 rounded-chip", dotTones[tone])} />} title={age ?? label}>
      {age ?? label}
    </DotName>
  );
}
