import { sortDirections } from "@jobtracker/shared";
import { sortDirectionFaces } from "../components/DataTable";
import { SegmentedControl } from "../components/SegmentedControl";
import { CheckList } from "./CheckList";
import { MenuRule } from "../components/picker/PickerMenu";
import type { ToolbarMenu, ToolbarMenuProps } from "./ToolbarMenu";

const directions = sortDirections.map((value) => ({ value, label: sortDirectionFaces[value].label }));

const title = "Sort";
const sortBy = "Sort by";

export const sortMenu: ToolbarMenu = {
  id: "sort",
  title,
  display: true,
  face: ({ sort }, fields) => {
    const { icon, word } = sortDirectionFaces[sort.direction];
    // Fields are empty while the list loads.
    const label = fields.find((field) => field.key === sort.field)?.label;
    return label === undefined
      ? { icon, text: title, name: title, value: "" }
      : { icon, text: label, name: `Sort by ${label}, ${word}`, value: `${label}, ${word}` };
  },
  // A list's default sort is its title, A to Z.
  changed: ({ sort }, fields) => {
    const field = fields.find((candidate) => candidate.key === sort.field);
    if (!field || (field.title && sort.direction === "asc")) return null;
    return `sorted by ${field.label}${sort.direction === "desc" ? " descending" : ""}`;
  },
  Body: SortBody,
};

// Stays open on a choice, so a field and its direction are set in one visit.
function SortBody({ fields, state: { sort }, onChange, touch }: ToolbarMenuProps) {
  const choices = fields.filter((field) => field.sortKey !== null).map((field) => ({ value: field.key, label: field.label }));
  return (
    <>
      <CheckList
        label={sortBy}
        choices={choices}
        checked={sort.field}
        onSelect={(key) => onChange((state) => ({ sort: { ...state.sort, field: key } }))}
        touch={touch}
      />
      <MenuRule />
      {/* Outside the command, whose Enter and arrow keys would act on the list instead. */}
      <SegmentedControl
        label="Direction"
        options={directions}
        value={sort.direction}
        onChange={(direction) => onChange((state) => ({ sort: { ...state.sort, direction } }))}
        className="flex w-full shrink-0 *:flex-1"
      />
    </>
  );
}
