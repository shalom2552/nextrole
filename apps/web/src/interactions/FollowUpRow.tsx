import { applicationType, contactType, copy, type EntityValues, type FollowUp, followUpField, loggedFollowUpTarget, subjectName } from "@nextrole/shared";
import { useEffect, useId, useState } from "react";
import { RecordProperty } from "../components/RecordLayout";
import { SegmentedControl } from "../components/SegmentedControl";
import { dayAfter } from "../dashboard/days";
import { useEntities } from "../entities/api";
import { EntityInlineField } from "../entities/EntityInlineField";
import { placed } from "../entities/fields/controls";
import { useRelatedRecord } from "../entities/use-record-identity";
import { useToday } from "../hooks/use-today";

const words = copy.records.interactions.followUpRow;

const ahead = { tomorrow: 1, days3: 3, week: 7 } as const;

type Choice = "none" | keyof typeof ahead | "pick";

const choices: readonly { value: Choice; label: string }[] = [
  { value: "none", label: copy.common.none },
  { value: "tomorrow", label: words.tomorrow },
  { value: "days3", label: words.days3 },
  { value: "week", label: words.week },
  { value: "pick", label: words.pick },
];

const owners = { applications: applicationType, contacts: contactType } as const;

export interface NewRowProps {
  values: EntityValues;
  onExtra: (extra: EntityValues) => void;
}

export function FollowUpRow({ values, onExtra }: NewRowProps) {
  const id = useId();
  const today = useToday();
  const [choice, setChoice] = useState<Choice>("none");
  const [picked, setPicked] = useState<FollowUp | null>(null);
  const target = loggedFollowUpTarget(values);
  const owner = target && owners[target.type];
  const records = useEntities(owner ? target.ids.map((one) => ({ type: owner, id: one })) : []);
  const toRelated = useRelatedRecord();
  const pickId = `${id}-pick`;

  useEffect(() => {
    if (choice === "pick") document.getElementById(pickId)?.focus();
  }, [choice, pickId]);

  if (!target || !owner) return null;
  const names = records.flatMap(({ data }) => (data ? [subjectName(target.type, toRelated(owner, data))] : []));

  const choose = (next: Choice) => {
    setChoice(next);
    const followUp = next === "none" ? null : next === "pick" ? picked : { at: placed(dayAfter(today, ahead[next]), null), timed: false, note: null };
    onExtra({ [followUpField.key]: followUp });
  };
  const pick = async (_field: unknown, value: unknown) => {
    setPicked(value as FollowUp | null);
    onExtra({ [followUpField.key]: value });
    return null;
  };

  return (
    <RecordProperty label={words.label} htmlFor={choice === "pick" ? pickId : undefined} stacked>
      <SegmentedControl id={id} label={words.label} options={choices} value={choice} describedBy={`${id}-hint`} className="self-start" onChange={choose} />
      {choice === "pick" && <EntityInlineField type={owner} id={pickId} field={followUpField} value={picked} placeholder={copy.fields.choose.placeholder} onSave={pick} />}
      <p id={`${id}-hint`} className="mt-label text-caption text-muted-foreground">
        {names.length > 0 && words.goesOn(names)}
      </p>
    </RecordProperty>
  );
}
