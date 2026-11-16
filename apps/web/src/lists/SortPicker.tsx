import type { ListField, ListState } from "@jobtracker/shared";
import { sortDirectionFaces } from "../components/DataTable";
import { IconButton } from "../components/IconButton";
import { CheckList } from "./CheckList";
import type { ListControls, PanelPickerProps } from "./list-controls";

// Fields are empty while the list loads.
const sortField = ({ sort }: ListState, fields: readonly ListField[]) => fields.find((field) => field.key === sort.field);

export const sortLabel = (state: ListState, fields: readonly ListField[]) => sortField(state, fields)?.label;

// A list's default sort is its title, A to Z.
export function sortChanged(state: ListState, fields: readonly ListField[]): string | null {
  const field = sortField(state, fields);
  const { direction } = state.sort;
  if (!field || (field.title && direction === "asc")) return null;
  return `sorted by ${field.label}${direction === "desc" ? " descending" : ""}`;
}

// Its arrow is the column header's, so it says which way the list runs.
export function SortDirection({ state: { sort }, onChange }: Pick<ListControls, "state" | "onChange">) {
  const { label, icon } = sortDirectionFaces[sort.direction];
  return (
    <IconButton
      label={label}
      icon={icon}
      variant="outline"
      tone="default"
      className="size-picker"
      onClick={() => onChange((state) => ({ sort: { ...state.sort, direction: state.sort.direction === "asc" ? "desc" : "asc" } }))}
    />
  );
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
        onChange((state) => ({ sort: { ...state.sort, field: key } }));
        close();
      }}
      touch={touch}
    />
  );
}
