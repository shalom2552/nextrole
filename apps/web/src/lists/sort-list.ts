import { type ListField, type ListSort, type ListState, openingSort, relevanceKey, copy } from "@nextrole/shared";
import type { ChoiceList, ListControls } from "./list-controls";

const sortField = ({ sort }: ListState, fields: readonly ListField[]) => fields.find((field) => field.key === sort.field);

const sortLabel = (state: ListState, fields: readonly ListField[]) => sortField(state, fields)?.label;

export function sortChanged(state: ListState, fields: readonly ListField[]): string | null {
  const field = sortField(state, fields);
  const { direction } = state.sort;
  const opening = openingSort(fields);
  if (!field || (field.key === opening?.field && direction === opening.direction)) return null;
  return copy.lists.display.sortChanged(field.label, direction === "desc");
}

export const flipSort = ({ sort }: ListState): Partial<ListState> => ({ sort: { ...sort, direction: sort.direction === "asc" ? "desc" : "asc" } });

export const sortsOneWay = (state: ListState, fields: readonly ListField[]) => sortField(state, fields)?.oneWay === true;

function nextSort(sort: ListSort, field: string, fields: readonly ListField[]): ListSort {
  const opensOn = fields.find((candidate) => candidate.opensOn)?.key;
  const opening = openingSort(fields);
  if (opensOn && opening && field === opensOn) return opening;
  if (opensOn && sort.field === opensOn) return { field, direction: "asc" };
  return { ...sort, field };
}

export function sortList({ fields, state, onChange }: ListControls): ChoiceList {
  const sortable = fields.filter((field) => field.sortKey !== null);
  const label = sortLabel(state, fields);
  return {
    kind: "choice",
    id: "sort",
    label: copy.lists.display.sort,
    title: copy.lists.display.sort,
    text: label,
    name: label === undefined ? copy.lists.display.sort : copy.lists.display.sortedBy(label),
    listLabel: copy.lists.display.sortBy,
    choices: [...sortable.filter((field) => field.key === relevanceKey), ...sortable.filter((field) => field.key !== relevanceKey)].map((field) => ({ value: field.key, label: field.label })),
    checked: state.sort.field,
    onSelect: (key) => onChange((current) => ({ sort: nextSort(current.sort, key, fields) })),
  };
}
