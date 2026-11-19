import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { inputName } from "../../components/native-input";
import { PickerSearch } from "../../components/picker/PickerSearch";
import { matchesName, PickerCommand, PickerEmpty, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps, type FilterUi, filterFor, putFilter, searchPast } from "./filter-change";

// Any of the checked options; each tap applies at once, and unchecking the last one removes the filter.
function OptionsFilter({ field, filter, context, touch, onChange }: FilterEditorProps<"options">) {
  const [search, setSearch] = useState("");
  const options = field.options?.(context) ?? [];
  const chosen = filter?.ids ?? [];
  const item = pickerItem(touch);

  function toggle(id: string) {
    onChange((state) => {
      const current = filterFor(state, field.key);
      const ids = current?.type === "options" ? current.ids : [];
      const next = ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
      return next.length === 0 ? dropFilter(field.key)(state) : putFilter({ field: field.key, type: "options", ids: next })(state);
    });
  }

  return (
    <PickerCommand filter={matchesName}>
      {options.length > searchPast && (
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("filters", `${field.key}-search`)} label={`Search ${field.label}`} placeholder="Search" />
      )}
      <PickerList label={field.label} touch={touch}>
        <PickerEmpty>{options.length === 0 ? "No options yet" : undefined}</PickerEmpty>
        {options.map((option) => {
          const checked = chosen.includes(option.id);
          return (
            <CommandItem key={option.id} value={option.id} keywords={[option.name]} aria-checked={checked} onSelect={() => toggle(option.id)} className={item}>
              <CheckMark checked={checked} />
              <span className="min-w-0 truncate">{option.name}</span>
            </CommandItem>
          );
        })}
      </PickerList>
    </PickerCommand>
  );
}

// Several can be picked, so each row shows a check box, as the Display panel's Columns do; drawn, not a control, since
// the row is the control.
function CheckMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      data-slot="checkbox"
      data-state={checked ? "checked" : "unchecked"}
      className="flex size-control-icon shrink-0 items-center justify-center text-primary-foreground"
    >
      {checked && (
        <span data-slot="checkbox-indicator" className="grid place-content-center">
          <CheckIcon />
        </span>
      )}
    </span>
  );
}

export const optionsFilter: FilterUi<"options"> = {
  condition: (filter, field, context) => {
    const names = (field.options?.(context) ?? []).filter((option) => filter.ids.includes(option.id)).map((option) => option.name);
    return names.length > 0 ? names.join(", ") : `${filter.ids.length} chosen`;
  },
  Editor: OptionsFilter,
};
