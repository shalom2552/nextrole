import { copy, type EntityValues, type FieldDefinition, type FixedListSlug, followUpAt, followUpField, localInstant, type WaitingState, waitingStates } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { calendarDaysSince, formatDays } from "../entities/fields/day";
import { DotName } from "../option-lists/OptionBadge";

type Tone = "attention" | "notice" | "pending" | "idle" | "done";

interface Age {
  shown: string;
  spoken: string;
}

interface FixedListMarks {
  tones: Readonly<Record<string, Tone>>;
  minWidth: number;
  age?: (value: string, values: EntityValues, today: string) => Age | null;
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

function followUpOverdue(value: string, values: EntityValues, today: string): Age | null {
  const at = value === "followUpDue" ? followUpAt(values[followUpField.key]) : null;
  const days = at === null ? 0 : calendarDaysSince(at, localInstant(today));
  return days > 0 ? { shown: overdue(formatDays(days, "narrow")), spoken: overdue(formatDays(days, "long")) } : null;
}

export const fixedListMarks: Partial<Record<FixedListSlug, FixedListMarks>> = {
  [waitingStates.slug]: { tones: waitingTones, minWidth: 220, age: followUpOverdue },
};

const quietTones: ReadonlySet<Tone> = new Set<Tone>(["idle", "done"]);

export function leftOffCards(field: FieldDefinition, value: unknown): boolean {
  if (field.kind !== "fixedOption" || typeof value !== "string") return false;
  const tone = fixedListMarks[field.fixedList]?.tones[value];
  return tone !== undefined && quietTones.has(tone);
}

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
    <DotName
      slot="value-mark"
      dot={<span aria-hidden className={cn("inline-block size-option-dot shrink-0 rounded-chip", dotTones[tone])} />}
      title={age?.shown ?? label}
      className={textTones[tone]}
    >
      {age ? (
        <>
          <span aria-hidden>{age.shown}</span>
          <span className="sr-only">{age.spoken}</span>
        </>
      ) : (
        label
      )}
    </DotName>
  );
}
