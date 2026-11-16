import { sortDirections } from "@jobtracker/shared";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { sortDirectionFaces } from "../components/DataTable";
import { PickerCommand, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { SegmentedControl } from "../components/SegmentedControl";
import { MenuRule, type ToolbarMenu, type ToolbarMenuProps } from "./ToolbarMenu";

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
    return label === undefined ? { icon, text: title, name: title } : { icon, text: label, name: `Sort by ${label}, ${word}` };
  },
  Body: SortBody,
};

// Stays open on a choice, so a field and its direction are set in one visit.
function SortBody({ fields, state: { sort }, onChange, touch }: ToolbarMenuProps) {
  const item = pickerItem(touch);
  return (
    <>
      <PickerCommand defaultValue={sort.field}>
        <PickerList label={sortBy} touch={touch}>
          <CommandGroup
            heading={sortBy}
            className="p-0 **:[[cmdk-group-heading]]:px-picker-item-x **:[[cmdk-group-heading]]:py-picker-item-y **:[[cmdk-group-heading]]:text-field-label **:[[cmdk-group-heading]]:text-faint"
          >
            {fields
              .filter((field) => field.sortKey !== null)
              .map((field) => (
                <CommandItem
                  key={field.key}
                  value={field.key}
                  data-checked={field.key === sort.field}
                  aria-checked={field.key === sort.field}
                  onSelect={() => onChange((state) => ({ sort: { ...state.sort, field: field.key } }))}
                  className={item}
                >
                  <span className="min-w-0 truncate">{field.label}</span>
                </CommandItem>
              ))}
          </CommandGroup>
        </PickerList>
      </PickerCommand>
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
