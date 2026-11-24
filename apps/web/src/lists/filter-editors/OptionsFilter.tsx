import { copy } from "@nextrole/shared";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { inputName } from "../../components/native-input";
import { useOptionColors } from "../../option-lists/colors";
import { ColorDot } from "../../option-lists/OptionBadge";
import { PickerSearch } from "../../components/picker/PickerSearch";
import { matchesName, PickerCheckBox, PickerCommand, PickerEmpty, PickerItemName, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps, type FilterUi, filterFor, putFilter, searchPast } from "./filter-change";

function OptionsFilter({ field, filter, context, touch, onChange }: FilterEditorProps<"options">) {
  const [search, setSearch] = useState("");
  const options = field.options?.(context) ?? [];
  const chosen = filter?.ids ?? [];
  const item = pickerItem(touch);
  const colorOf = useOptionColors();
  const list = field.field?.kind === "singleOption" || field.field?.kind === "multiOption" ? field.field.list : undefined;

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
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("filters", `${field.key}-search`)} label={copy.lists.filter.searchOptions(field.label)} placeholder={copy.common.search} />
      )}
      <PickerList label={field.label} touch={touch}>
        <PickerEmpty>{options.length === 0 ? copy.lists.filter.noOptions : undefined}</PickerEmpty>
        {options.map((option) => {
          const checked = chosen.includes(option.id);
          const hex = list && colorOf(list, option.color);
          return (
            <CommandItem key={option.id} value={option.id} keywords={[option.name]} aria-checked={checked} onSelect={() => toggle(option.id)} className={item}>
              <PickerCheckBox checked={checked} />
              {hex && <ColorDot hex={hex} className="size-option-dot" />}
              <PickerItemName name={option.name} />
            </CommandItem>
          );
        })}
      </PickerList>
    </PickerCommand>
  );
}

export const optionsFilter: FilterUi<"options"> = {
  condition: (filter, field, context) => {
    const names = (field.options?.(context) ?? []).filter((option) => filter.ids.includes(option.id)).map((option) => option.name);
    return names.length > 0 ? names.join(", ") : copy.lists.filter.chosen(filter.ids.length);
  },
  Editor: OptionsFilter,
};
