import { copy, dayOf, type EntityType, type EntityValues, entityTypeOf, type FollowUp, followUpAhead, followUpField, loggedFollowUpTarget, whenDay } from "@nextrole/shared";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ErrorText } from "../components/ErrorText";
import { RecordProperty } from "../components/RecordLayout";
import { SegmentedControl } from "../components/SegmentedControl";
import { dayAfter, startDay } from "../dashboard/days";
import type { NewRowProps } from "../entities/EntityNewPage";
import { EntityInlineField } from "../entities/EntityInlineField";
import { placed } from "../entities/fields/controls";
import { formatDay } from "../entities/fields/day";
import { useToday } from "../hooks/use-today";

const words = copy.records.interactions.followUpRow;

type Ahead = (typeof followUpAhead)[number];
type Choice = "none" | `${Ahead}` | "choose";

const choices: readonly { value: Choice; label: string }[] = [
  { value: "none", label: copy.common.none },
  ...followUpAhead.map((days) => ({ value: `${days}` as const, label: words.ahead[days] })),
  { value: "choose", label: words.choose },
];

const loggedDay = (values: EntityValues) => (typeof values.occurredAt === "string" ? dayOf(new Date(values.occurredAt)) : undefined);

function followUpOf(choice: Choice, chosen: FollowUp | null, today: string, values: EntityValues): FollowUp | null {
  if (choice === "none") return null;
  if (choice === "choose") return chosen;
  return { at: placed(dayAfter(startDay(today, loggedDay(values)), Number(choice)), null), timed: false, note: null };
}

export function FollowUpRow({ id, values, related, error, onExtra }: NewRowProps) {
  const today = useToday();
  const [choice, setChoice] = useState<Choice>("none");
  const [chosen, setChosen] = useState<FollowUp | null>(null);
  const target = loggedFollowUpTarget(values);
  const dayBoxId = `${id}-day`;

  useEffect(() => {
    if (choice === "choose") document.getElementById(dayBoxId)?.focus();
  }, [choice, dayBoxId]);

  if (!target) return null;
  const owner = entityTypeOf(target.type) as EntityType;
  const shown = followUpOf(choice, chosen, today, values);
  const names = target.ids.flatMap((one) => (related?.[one] ? [related[one].oneLine] : []));
  const hintId = shown && names.length > 0 ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  const report = (next: Choice, kept: FollowUp | null) =>
    onExtra(
      next === "none"
        ? null
        : (sent) => {
            const followUp = loggedFollowUpTarget(sent) && followUpOf(next, kept, dayOf(new Date()), sent);
            return followUp ? { [followUpField.key]: followUp } : {};
          },
    );
  const choose = (next: Choice) => {
    setChoice(next);
    report(next, chosen);
  };
  const keepDay = async (_field: unknown, value: unknown) => {
    setChosen(value as FollowUp | null);
    report(choice, value as FollowUp | null);
    return null;
  };

  return (
    <RecordProperty label={words.label} htmlFor={choice === "choose" ? dayBoxId : undefined} stacked>
      <SegmentedControl
        id={id}
        label={words.label}
        options={choices}
        value={choice}
        describedBy={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        invalid={error !== undefined}
        className={cn("self-start", choice === "choose" && "mb-buttons")}
        onChange={choose}
      />
      {choice === "choose" && <EntityInlineField type={owner} id={dayBoxId} field={followUpField} value={chosen} placeholder={copy.fields.choose.placeholder} onSave={keepDay} />}
      {hintId && shown && (
        <p id={hintId} className="mt-label text-caption text-muted-foreground">
          {words.goesOn(names, formatDay(whenDay(shown)))}
        </p>
      )}
      {errorId && (
        <ErrorText id={errorId} className="mt-label">
          {error}
        </ErrorText>
      )}
    </RecordProperty>
  );
}
