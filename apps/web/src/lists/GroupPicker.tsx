import { copy } from "@nextrole/shared";
import type { ListField, ListState } from "@nextrole/shared";
import { CheckList } from "./CheckList";
import type { PanelPickerProps } from "./list-controls";

export const noGrouping = copy.lists.display.noGrouping;
// Not a field key, so the none entry cannot collide with a field in the command's value matching.
const noneValue = "~none";

// Fields are empty while the list loads.
export const groupLabel = ({ group }: ListState, fields: readonly ListField[]) =>
  group === null ? undefined : fields.find((field) => field.key === group)?.label;

export function groupChanged(state: ListState, fields: readonly ListField[]): string | null {
  const label = groupLabel(state, fields);
  return label === undefined ? null : copy.lists.display.groupChanged(label);
}

// One choice, so it goes back to the panel once it is made.
export function GroupPicker({ fields, state: { group }, onChange, touch, close }: PanelPickerProps) {
  const choices = [
    { value: noneValue, label: noGrouping },
    ...fields.filter((field) => field.grouping !== null).map((field) => ({ value: field.key, label: field.label })),
  ];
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
