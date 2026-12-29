import { boardFields, boardGroup, copy } from "@nextrole/shared";
import type { ListField, ListState } from "@nextrole/shared";
import type { ChoiceList, ListControls } from "./list-controls";

const noneValue = "~ungrouped";

export const groupLabel = ({ group }: ListState, fields: readonly ListField[]) => (group === null ? undefined : fields.find((field) => field.key === group)?.label);

export function groupChanged(state: ListState, fields: readonly ListField[]): string | null {
  if (state.viewType === "kanban" && state.group === boardGroup(fields, null)) return null;
  const label = groupLabel(state, fields);
  return label === undefined ? null : copy.lists.display.groupChanged(label);
}

function groupedBy(key: string | null, fields: readonly ListField[], sort: ListState["sort"]): Partial<ListState> {
  const sortsBy = key !== null && key !== sort.field && fields.find((field) => field.key === key)?.grouping?.byTime;
  return { group: key, hiddenColumns: [], ...(sortsBy && { sort: { field: key, direction: "desc" } }) };
}

export function groupList({ fields, state, onChange }: ListControls): ChoiceList {
  const board = state.viewType === "kanban";
  const groupable = board ? boardFields(fields) : fields.filter((field) => field.grouping !== null);
  const choices = groupable.map((field) => ({ value: field.key, label: field.label }));
  const label = groupLabel(state, fields);
  return {
    kind: "choice",
    id: "group",
    label: copy.lists.display.group,
    title: copy.lists.display.group,
    text: label ?? copy.lists.display.noGrouping,
    name: label === undefined ? copy.lists.display.noGrouping : copy.lists.display.groupedBy(label),
    listLabel: copy.lists.display.groupBy,
    choices: board ? choices : [{ value: noneValue, label: copy.lists.display.noGrouping }, ...choices],
    checked: state.group ?? noneValue,
    onSelect: (value) => onChange((current) => groupedBy(value === noneValue ? null : value, fields, current.sort)),
  };
}
