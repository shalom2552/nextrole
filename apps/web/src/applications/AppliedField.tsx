import {
  applicationAppliedField as field,
  appliedEntry,
  applicationStageField as stageField,
  applicationType,
  copy,
  dayOf,
  type EntityRecord,
  type FieldOfKind,
  movedToDay,
  type Option,
  parseStageHistoryEntry,
  placedAt,
  type StageHistoryEntry,
} from "@nextrole/shared";
import { InlineField } from "../components/InlineField";
import { Loaded } from "../components/LoadError";
import { inputName } from "../components/native-input";
import type { ComputedControl } from "../entities/EntityRecordView";
import { DateControl } from "../entities/fields/controls";
import { formatInstantDay } from "../entities/fields/day";
import { useToday } from "../hooks/use-today";
import { useListDefinition, useOptionList } from "../option-lists/api";
import { useEditStageHistoryEntry, useStageHistory } from "./stage-history-api";

const label = field.label;
const dayField: FieldOfKind<"date"> = { ...field, time: false };

export function appliedControl(record: EntityRecord): ComputedControl {
  const at = record.values[field.key];
  if (typeof at === "string") return { control: (id) => <AppliedDay id={id} record={record} at={at} /> };
  return {
    shown: (
      <>
        <span data-slot="computed-value" className="min-w-0 text-body text-faint">
          {field.noValue}
        </span>
        <span className="text-caption text-faint">{copy.records.applied.openHint}</span>
      </>
    ),
  };
}

interface Move {
  entry: StageHistoryEntry;
  enteredAt: string;
}

function AppliedDay({ id, record, at }: { id: string; record: EntityRecord; at: string }) {
  const history = useStageHistory(record.id);
  const stages = useOptionList(useListDefinition(stageField.list));
  const day = (
    <span data-slot="computed-value" className="min-w-0 truncate text-body">
      {formatInstantDay(at)}
    </span>
  );
  return (
    <Loaded query={history} title={copy.common.loadError(copy.terms.stageHistory.title)} inline loading={day}>
      {(entries) => (
        <Loaded query={stages} title={copy.common.loadError(stageField.label)} inline loading={day}>
          {(options) => {
            const entry = appliedEntry(entries, options);
            return entry ? <AppliedPicker id={id} record={record} at={at} entries={entries} options={options} entry={entry} /> : day;
          }}
        </Loaded>
      )}
    </Loaded>
  );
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
  const today = useToday();

  function moveTo(day: string | null): Move | string {
    if (day === null) return copy.common.requiredError(label);
    const now = new Date();
    const moved = movedToDay(entry.enteredAt, day, now);
    if (!parseStageHistoryEntry({ enteredAt: moved }, "update", now).ok) return copy.records.stageHistory.futureError(label);
    const placed = placedAt(entries, entry.id, moved);
    if (typeof placed === "string") return { entry, enteredAt: placed };
    const name = options.find((option) => option.id === placed.neighbor.stageId)?.name ?? stageField.label;
    return placed.must === "after" ? copy.records.applied.afterError(label, name) : copy.records.applied.beforeError(label, name);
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
          name={inputName(applicationType.slug, field.key)}
          field={dayField}
          value={control.value}
          invalid={control.invalid}
          describedBy={control.describedBy}
          required
          inPlace
          max={today}
          onChange={(next) => control.onChange(typeof next === "string" ? next : null)}
          onCommit={(next) => control.commit(typeof next === "string" ? next : null)}
        />
      )}
    </InlineField>
  );
}
