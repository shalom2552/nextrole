import { type ListField, type ListSort, type ListState, openingSort } from "@nextrole/shared";
import { sortDirectionFaces } from "../components/DataTable";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { CheckList } from "./CheckList";
import type { ListControls, PanelPickerProps } from "./list-controls";

// Fields are empty while the list loads.
const sortField = ({ sort }: ListState, fields: readonly ListField[]) => fields.find((field) => field.key === sort.field);

export const sortLabel = (state: ListState, fields: readonly ListField[]) => sortField(state, fields)?.label;

// Against the order the list opens on: its title, A to Z, unless the type says otherwise.
export function sortChanged(state: ListState, fields: readonly ListField[]): string | null {
  const field = sortField(state, fields);
  const { direction } = state.sort;
  const opening = openingSort(fields);
  if (!field || (field.key === opening?.field && direction === opening.direction)) return null;
  return `sorted by ${field.label}${direction === "desc" ? " descending" : ""}`;
}

// Its arrow is the column header's, so it says which way the list runs.
export function SortDirection({ state: { sort }, onChange, className }: Pick<ListControls, "state" | "onChange"> & { className?: string | undefined }) {
  const { label, icon } = sortDirectionFaces[sort.direction];
  return (
    <IconButton
      label={label}
      icon={icon}
      variant="outline"
      tone="default"
      className={cn("size-picker", className)}
      onClick={() => onChange((state) => ({ sort: { ...state.sort, direction: state.sort.direction === "asc" ? "desc" : "asc" } }))}
    />
  );
}

// The direction carries over to another field, but not out of or into the order the list opens on: newest first
// would otherwise turn a name sort Z to A.
function nextSort(sort: ListSort, field: string, fields: readonly ListField[]): ListSort {
  const opensOn = fields.find((candidate) => candidate.opensOn)?.key;
  const opening = openingSort(fields);
  if (opensOn && opening && field === opensOn) return opening;
  if (opensOn && sort.field === opensOn) return { field, direction: "asc" };
  return { ...sort, field };
}

// One choice, so it goes back to the panel once it is made.
export function SortPicker({ fields, state: { sort }, onChange, touch, close }: PanelPickerProps) {
  const choices = fields.filter((field) => field.sortKey !== null).map((field) => ({ value: field.key, label: field.label }));
  return (
    <CheckList
      label="Sort by"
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
