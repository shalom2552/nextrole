import { boardFields, boardGroup, copy } from "@nextrole/shared";
import type { ListField, ListState } from "@nextrole/shared";
import { CheckList } from "./CheckList";
import type { PanelPickerProps } from "./list-controls";

const noneValue = "~ungrouped";

export const groupLabel = ({ group }: ListState, fields: readonly ListField[]) =>
  group === null ? undefined : fields.find((field) => field.key === group)?.label;

export function groupChanged(state: ListState, fields: readonly ListField[]): string | null {
  if (state.viewType === "kanban" && state.group === boardGroup(fields, null)) return null;
  const label = groupLabel(state, fields);
  return label === undefined ? null : copy.lists.display.groupChanged(label);
}

function groupedBy(key: string | null, fields: readonly ListField[], sort: ListState["sort"]): Partial<ListState> {
  const sortsBy = key !== null && key !== sort.field && fields.find((field) => field.key === key)?.grouping?.byTime;
  return { group: key, hiddenColumns: [], ...(sortsBy && { sort: { field: key, direction: "desc" } }) };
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
        onChange((current) => groupedBy(value === noneValue ? null : value, fields, current.sort));
        close();
      }}
      touch={touch}
    />
  );
}
