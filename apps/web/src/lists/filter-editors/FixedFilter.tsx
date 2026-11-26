import { copy, type FixedValue, fixedValuesOf, type ListField } from "@nextrole/shared";
import { CommandItem } from "@/components/ui/command";
import { PickerCheckBox, PickerCommand, PickerItemName, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps, type FilterUi, filterFor, putFilter } from "./filter-change";

const valuesOf = (field: ListField): readonly FixedValue[] => (field.field?.kind === "fixedOption" ? fixedValuesOf(field.field) : []);

function FixedFilter({ field, filter, touch, onChange }: FilterEditorProps<"fixed">) {
  const chosen = filter?.values ?? [];
  const item = pickerItem(touch);

  function toggle(value: string) {
    onChange((state) => {
      const current = filterFor(state, field.key);
      const values = current?.type === "fixed" ? current.values : [];
      const next = values.includes(value) ? values.filter((other) => other !== value) : [...values, value];
      return next.length === 0 ? dropFilter(field.key)(state) : putFilter({ field: field.key, type: "fixed", values: next })(state);
    });
  }

  return (
    <PickerCommand>
      <PickerList label={field.label} touch={touch}>
        {valuesOf(field).map((entry) => {
          const checked = chosen.includes(entry.value);
          return (
            <CommandItem key={entry.value} value={entry.value} keywords={[entry.label]} aria-checked={checked} onSelect={() => toggle(entry.value)} className={item}>
              <PickerCheckBox checked={checked} />
              <PickerItemName name={entry.label} />
            </CommandItem>
          );
        })}
      </PickerList>
    </PickerCommand>
  );
}

export const fixedFilter: FilterUi<"fixed"> = {
  condition: (filter, field) =>
    copy.lists.filter.picked(
      valuesOf(field)
        .filter((entry) => filter.values.includes(entry.value))
        .map((entry) => entry.label),
    ),
  Editor: FixedFilter,
};
