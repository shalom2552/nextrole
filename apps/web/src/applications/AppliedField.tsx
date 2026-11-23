import {
  appliedEntry,
  applicationStageField as stageField,
  applicationType,
  copy,
  dayOf,
  type EntityRecord,
  type FieldOfKind,
  isOpenStage,
  movedToDay,
  type Option,
  outOfOrder,
  type StageHistoryEntry,
} from "@nextrole/shared";
import { InlineField } from "../components/InlineField";
import { inputName } from "../components/native-input";
import { DateControl } from "../entities/fields/controls";
import { formatInstant, formatInstantDay } from "../entities/fields/day";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { useEditStageHistoryEntry, useStageHistory } from "./stage-history-api";

const label = copy.terms.applied.title;
const dayField: FieldOfKind<"date"> = { key: "applied", label, kind: "date" };

export function AppliedField({ id, record }: { id: string; record: EntityRecord }) {
  const at = record.values.applied;
  if (typeof at !== "string") {
    return (
      <>
        <span data-slot="computed-value" className="min-w-0 text-body text-faint">
          {copy.records.applied.none}
        </span>
        <span className="text-caption text-muted-foreground">{copy.records.applied.openHint}</span>
      </>
    );
  }
  return <AppliedDay id={id} record={record} at={at} />;
}

interface Move {
  entry: StageHistoryEntry;
  enteredAt: string;
}

function AppliedDay({ id, record, at }: { id: string; record: EntityRecord; at: string }) {
  const history = useStageHistory(record.id);
  const stages = useOptionList(useListDefinition(stageField.list));
  const entries = history.data;
  const options = stages.data;
  const entry = entries && options && appliedEntry(entries, (stageId) => options.some((option) => option.id === stageId && isOpenStage(option)));
  if (!entries || !options || !entry) {
    return (
      <span data-slot="computed-value" className="min-w-0 truncate text-body">
        {formatInstantDay(at)}
      </span>
    );
  }
  return <AppliedPicker id={id} record={record} at={at} entries={entries} options={options} entry={entry} />;
}

interface AppliedPickerProps {
  id: string;
  record: EntityRecord;
  at: string;
  entries: readonly StageHistoryEntry[];
  options: readonly Option[];
  entry: StageHistoryEntry;
}

function AppliedPicker({ id, record, at, entries, options, entry }: AppliedPickerProps) {
  const edit = useEditStageHistoryEntry(record.id);

  function moveTo(day: string | null): Move | string {
    if (day === null) return copy.common.requiredError(label);
    if (day > dayOf(new Date())) return copy.records.stageHistory.futureError(label);
    const enteredAt = movedToDay(entry.enteredAt, day, new Date());
    const wrong = outOfOrder(entries, entry.id, enteredAt);
    if (!wrong) return { entry, enteredAt };
    const name = nameOf(options, wrong.neighbor.stageId);
    const when = dayOf(new Date(wrong.neighbor.enteredAt)) === day ? formatInstant(wrong.neighbor.enteredAt) : formatInstantDay(wrong.neighbor.enteredAt);
    return wrong.must === "after" ? copy.records.applied.afterError(label, name, when) : copy.records.applied.beforeError(label, name, when);
  }

  async function save(day: string | null) {
    const move = moveTo(day);
    if (typeof move === "string") return move;
    await edit.mutateAsync({ id: move.entry.id, patch: { enteredAt: move.enteredAt }, stageBefore: String(record.values[stageField.key]) });
    return null;
  }

  return (
    <InlineField<string | null>
      id={id}
      value={dayOf(new Date(at))}
      check={(day) => {
        const move = moveTo(day);
        return typeof move === "string" ? move : null;
      }}
      onSave={save}
    >
      {(control) => (
        <DateControl
          id={control.id}
          name={inputName(applicationType.slug, dayField.key)}
          field={dayField}
          value={control.value}
          invalid={control.invalid}
          describedBy={control.describedBy}
          required
          inPlace
          onChange={(next) => control.onChange(typeof next === "string" ? next : null)}
          onCommit={(next) => control.commit(typeof next === "string" ? next : null)}
        />
      )}
    </InlineField>
  );
}

const nameOf = (options: readonly Option[], stageId: string) => options.find((option) => option.id === stageId)?.name ?? stageField.label;
