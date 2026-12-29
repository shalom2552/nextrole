import { calendarFields, copy } from "@nextrole/shared";
import type { BoardDisplay } from "./board-columns";
import { boardColumnsList, cardFieldsList, columnsList } from "./columns-list";
import { groupList } from "./group-list";
import type { ChoiceList, DisplayList, ListControls } from "./list-controls";
import { sortList } from "./sort-list";

function dateFieldList({ fields, state, onChange }: ListControls): ChoiceList {
  const label = fields.find((field) => field.key === state.calendarField)?.label;
  return {
    kind: "choice",
    id: "dateField",
    label: copy.lists.display.dateField,
    title: copy.lists.display.dateField,
    text: label,
    name: label === undefined ? copy.lists.display.dateField : copy.lists.display.dateFieldBy(label),
    listLabel: copy.lists.display.dateField,
    choices: calendarFields(fields).map((field) => ({ value: field.key, label: field.label })),
    checked: state.calendarField ?? "",
    onSelect: (calendarField) => onChange({ calendarField }),
  };
}

export function displayLists(controls: ListControls, { fixed, board }: { fixed: boolean; board: BoardDisplay | undefined }): readonly DisplayList[] {
  const { viewType } = controls.state;
  if (viewType === "calendar") return [dateFieldList(controls)];
  const shown = viewType !== "kanban" ? [columnsList(controls)] : board ? [boardColumnsList(controls, board), cardFieldsList(controls, board)] : [];
  return [sortList(controls), ...(fixed ? [] : [groupList(controls)]), ...shown];
}
