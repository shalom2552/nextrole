import { CommandItem } from "@/components/ui/command";
import { PickerCommand, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { type FilterEditorProps, type FilterUi, putFilter } from "./filter-change";

const choices = [
  { checked: true, label: "Checked" },
  { checked: false, label: "Not checked" },
];

// A list, not a two-way switch: a new filter has no side picked until the user picks one.
function CheckboxFilter({ field, filter, touch, onChange }: FilterEditorProps<"checkbox">) {
  const item = pickerItem(touch);
  return (
    <PickerCommand>
      <PickerList label={field.label} touch={touch} capped={false}>
        {choices.map(({ checked, label }) => (
          <CommandItem
            key={label}
            value={label}
            data-checked={filter?.checked === checked}
            aria-checked={filter?.checked === checked}
            onSelect={() => onChange(putFilter({ field: field.key, type: "checkbox", checked }))}
            className={item}
          >
            <span className="min-w-0 truncate">{label}</span>
          </CommandItem>
        ))}
      </PickerList>
    </PickerCommand>
  );
}

export const checkboxFilter: FilterUi<"checkbox"> = {
  condition: (filter) => (choices.find(({ checked }) => checked === filter.checked)?.label ?? "").toLowerCase(),
  Editor: CheckboxFilter,
};
