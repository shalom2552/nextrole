import { type ListField, type ListSort, type ListState, openingSort, relevanceKey, copy } from "@nextrole/shared";
import { sortDirectionFaces } from "../components/DataTable";
import { IconButton } from "../components/IconButton";
import { CheckList } from "./CheckList";
import type { ListControls, PanelPickerProps } from "./list-controls";

const sortField = ({ sort }: ListState, fields: readonly ListField[]) => fields.find((field) => field.key === sort.field);

export const sortLabel = (state: ListState, fields: readonly ListField[]) => sortField(state, fields)?.label;

export function sortChanged(state: ListState, fields: readonly ListField[]): string | null {
  const field = sortField(state, fields);
  const { direction } = state.sort;
  const opening = openingSort(fields);
  if (!field || (field.key === opening?.field && direction === opening.direction)) return null;
  return copy.lists.display.sortChanged(field.label, direction === "desc");
}

export function SortDirection({ state: { sort }, onChange }: Pick<ListControls, "state" | "onChange">) {
  const { label, icon } = sortDirectionFaces[sort.direction];
  return (
    <IconButton
      label={label}
      icon={icon}
      variant="outline"
      size="icon"
      tone="default"
      onClick={() => onChange((state) => ({ sort: { ...state.sort, direction: state.sort.direction === "asc" ? "desc" : "asc" } }))}
    />
  );
}

function nextSort(sort: ListSort, field: string, fields: readonly ListField[]): ListSort {
  const opensOn = fields.find((candidate) => candidate.opensOn)?.key;
  const opening = openingSort(fields);
  if (opensOn && opening && field === opensOn) return opening;
  if (opensOn && sort.field === opensOn) return { field, direction: "asc" };
  return { ...sort, field };
}

export function SortPicker({ fields, state: { sort }, onChange, touch, close }: PanelPickerProps) {
  const sortable = fields.filter((field) => field.sortKey !== null);
  const choices = [...sortable.filter((field) => field.key === relevanceKey), ...sortable.filter((field) => field.key !== relevanceKey)].map((field) => ({ value: field.key, label: field.label }));
  return (
    <CheckList
      label={copy.lists.display.sortBy}
      name="sort"
      choices={choices}
      checked={sort.field}
      onSelect={(key) => {
        onChange((state) => ({ sort: nextSort(state.sort, key, fields) }));
        close();
      }}
      touch={touch}
    />
  );
}
