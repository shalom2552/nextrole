import { copy, type EntityValues, type FixedListSlug, followUpAt, followUpField, type WaitingState } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { calendarDaysSince, formatDays } from "../entities/fields/day";

type Tone = "attention" | "notice" | "pending" | "idle" | "done";

interface Age {
  shown: string;
  spoken: string;
}

interface FixedListMarks {
  tones: Readonly<Record<string, Tone>>;
  minWidth: number;
  age?: (value: string, values: EntityValues, now: Date) => Age | null;
}

const waitingTones: Record<WaitingState, Tone> = {
  followUpDue: "attention",
  waitingOnMe: "attention",
  quiet: "notice",
  waitingOnThem: "pending",
  notStarted: "idle",
  closed: "done",
};

const overdue = copy.optionLists.fixed.waitingStates.followUpOverdue;

function followUpOverdue(value: string, values: EntityValues, now: Date): Age | null {
  const at = value === "followUpDue" ? followUpAt(values[followUpField.key]) : null;
  const days = at === null ? 0 : calendarDaysSince(at, now);
  return days > 0 ? { shown: overdue(formatDays(days, "narrow")), spoken: overdue(formatDays(days, "long")) } : null;
}

export const fixedListMarks: Partial<Record<FixedListSlug, FixedListMarks>> = {
  "waiting-states": { tones: waitingTones, minWidth: 220, age: followUpOverdue },
};

const dotTones: Record<Tone, string> = {
  attention: "bg-primary",
  notice: "border border-primary",
  pending: "border border-muted-foreground",
  idle: "border border-faint",
  done: "bg-faint",
};

const textTones: Record<Tone, string> = {
  attention: "",
  notice: "",
  pending: "text-muted-foreground",
  idle: "text-faint",
  done: "text-faint",
};

export function FixedValueMark({ label, tone, age }: { label: string; tone: Tone; age?: Age | null }) {
  return (
    <span data-slot="value-mark" data-tone={tone} className={cn("inline-flex min-w-0 max-w-full items-center gap-option-dot-gap align-top", textTones[tone])}>
      <span aria-hidden className={cn("inline-block size-option-dot shrink-0 rounded-chip", dotTones[tone])} />
      <span className="truncate" title={age?.shown ?? label}>
        {age ? (
          <>
            <span aria-hidden>{age.shown}</span>
            <span className="sr-only">{age.spoken}</span>
          </>
        ) : (
          label
        )}
      </span>
    </span>
  );
}
