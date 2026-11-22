import { boardFields, copy } from "@nextrole/shared";
import type { ListField, ListState } from "@nextrole/shared";
import { CheckList } from "./CheckList";
import type { PanelPickerProps } from "./list-controls";

const noneValue = "~none";

export const groupLabel = ({ group }: ListState, fields: readonly ListField[]) =>
  group === null ? undefined : fields.find((field) => field.key === group)?.label;

export function boardGroup(fields: readonly ListField[], group: string | null): string | null {
  const board = boardFields(fields);
  return (board.find((field) => field.key === group) ?? board.find((field) => field.boardDefault) ?? board[0])?.key ?? null;
}

export function groupChanged(state: ListState, fields: readonly ListField[]): string | null {
  if (state.viewType === "kanban" && state.group === boardGroup(fields, null)) return null;
  const label = groupLabel(state, fields);
  return label === undefined ? null : copy.lists.display.groupChanged(label);
}

export function GroupPicker({ fields, state: { group, viewType }, onChange, touch, close }: PanelPickerProps) {
  const fieldChoices = (viewType === "kanban" ? boardFields(fields) : fields.filter((field) => field.grouping !== null)).map((field) => ({
    value: field.key,
    label: field.label,
  }));
  const choices = viewType === "kanban" ? fieldChoices : [{ value: noneValue, label: copy.lists.display.noGrouping }, ...fieldChoices];
  return (
    <CheckList
      label={copy.lists.display.groupBy}
      name="group"
      choices={choices}
      checked={group ?? noneValue}
      onSelect={(value) => {
        onChange({ group: value === noneValue ? null : value });
        close();
      }}
      touch={touch}
    />
  );
}
